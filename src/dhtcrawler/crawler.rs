use crate::dhtcrawler::bootstrap::{canonical_ip, BootstrapResolver};
use crate::dhtcrawler::caches::{canonical_peer_addr, FailedPeersCache, SeenNodesFilter};
use crate::dhtcrawler::config::CrawlerConfig;
use crate::dhtcrawler::ignore_hashes::IgnoreHashes;
use crate::protocol::dht::client::DhtClient;
use crate::protocol::dht::ktable::{HashPeer, KTable, NodeOption, NodeSnapshot};
use crate::protocol::dht::responder::Responder;
use crate::protocol::dht::server::{ClientError, DhtServer};
use crate::protocol::id::Id;
use crate::protocol::metainfo::banning;
use crate::protocol::metainfo::requester::{MetadataRequester, RequesterConfig};
use crate::protocol::metainfo::Info;
use std::collections::HashSet;
use std::net::{IpAddr, SocketAddr};
use std::sync::{Arc, Mutex, RwLock};
use std::time::{Duration, SystemTime};
use tokio::sync::{mpsc, Semaphore};
use tokio::task::JoinHandle;
use tokio_util::sync::CancellationToken;
use tracing::{debug, warn};

#[derive(Clone, Debug)]
pub struct DiscoveredNode {
    pub id: Id,
    pub addr: SocketAddr,
}

#[derive(Clone, Debug)]
struct HashRequest {
    info_hash: Id,
    node: Option<SocketAddr>,
    direct_peer: Option<SocketAddr>,
}

#[derive(Clone, Debug)]
struct MetadataRequest {
    info_hash: Id,
    node: Option<SocketAddr>,
    peers: Vec<SocketAddr>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ScrapeStats {
    pub seeders: u32,
    pub leechers: u32,
}

#[derive(Clone, Debug)]
pub struct DiscoveredTorrent {
    pub info_hash: Id,
    pub meta_info: Info,
    pub node: Option<SocketAddr>,
    pub scrape: Option<ScrapeStats>,
}

struct Inner {
    config: CrawlerConfig,
    ktable: Arc<KTable>,
    server: DhtServer,
    client: DhtClient,
    requester: MetadataRequester,
    bootstrap_resolver: Arc<BootstrapResolver>,
    seen_nodes: SeenNodesFilter,
    failed_peers: FailedPeersCache,
    ignore_hashes: IgnoreHashes,
    output_tx: mpsc::Sender<DiscoveredTorrent>,
    discovered_tx: mpsc::Sender<DiscoveredNode>,
    get_peers_tx: mpsc::Sender<HashRequest>,
    metadata_tx: mpsc::Sender<MetadataRequest>,
    node_sem: Arc<Semaphore>,
    sought_node_id: RwLock<Id>,
}

#[derive(Clone)]
pub struct Crawler {
    inner: Arc<Inner>,
    discovered_rx: Arc<Mutex<Option<mpsc::Receiver<DiscoveredNode>>>>,
    get_peers_rx: Arc<Mutex<Option<mpsc::Receiver<HashRequest>>>>,
    metadata_rx: Arc<Mutex<Option<mpsc::Receiver<MetadataRequest>>>>,
}

impl Crawler {
    pub async fn bind(
        config: CrawlerConfig,
    ) -> Result<(Self, mpsc::Receiver<DiscoveredTorrent>), std::io::Error> {
        let node_id = Id::random_with_client_suffix();
        let ktable = Arc::new(KTable::new(node_id));
        let responder = Arc::new(Responder::new(node_id, Arc::clone(&ktable)));
        let server = DhtServer::bind(&config.dht_server, responder).await?;
        let client = DhtClient::new(server.clone(), node_id, config.allow_ipv6);
        let scaling = config.scaling_factor.max(1);
        let requester = MetadataRequester::new(RequesterConfig {
            request_timeout: config.metadata_requester_timeout,
            max_concurrent_requests: (8 * scaling).clamp(16, 96),
        });

        let (output_tx, output_rx) = mpsc::channel(1000);
        let (discovered_tx, discovered_rx) = mpsc::channel(100 * scaling);
        let (get_peers_tx, get_peers_rx) = mpsc::channel(10 * scaling);
        let (metadata_tx, metadata_rx) = mpsc::channel(10 * scaling);

        let inner = Arc::new(Inner {
            config: config.clone(),
            ktable,
            server,
            client,
            requester,
            bootstrap_resolver: Arc::new(BootstrapResolver::new(config.allow_ipv6)),
            seen_nodes: SeenNodesFilter::new_default(),
            failed_peers: FailedPeersCache::new_default(),
            ignore_hashes: IgnoreHashes::new_default(),
            output_tx,
            discovered_tx,
            get_peers_tx,
            metadata_tx,
            node_sem: Arc::new(Semaphore::new(10 * scaling)),
            sought_node_id: RwLock::new(Id::random()),
        });

        Ok((
            Self {
                inner,
                discovered_rx: Arc::new(Mutex::new(Some(discovered_rx))),
                get_peers_rx: Arc::new(Mutex::new(Some(get_peers_rx))),
                metadata_rx: Arc::new(Mutex::new(Some(metadata_rx))),
            },
            output_rx,
        ))
    }

    pub fn node_id(&self) -> Id {
        self.inner.ktable.origin()
    }

    pub fn ktable(&self) -> Arc<KTable> {
        Arc::clone(&self.inner.ktable)
    }

    pub fn server(&self) -> DhtServer {
        self.inner.server.clone()
    }

    pub fn client(&self) -> DhtClient {
        self.inner.client.clone()
    }

    pub fn start(&self, shutdown: CancellationToken) -> Vec<JoinHandle<()>> {
        let discovered_rx = self
            .discovered_rx
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take();
        let get_peers_rx = self
            .get_peers_rx
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take();
        let metadata_rx = self
            .metadata_rx
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take();
        let mut handles = Vec::new();
        let inner = Arc::clone(&self.inner);

        let server_handle = inner.start_server();
        if let Some(h) = server_handle {
            handles.push(h);
        }

        handles.extend(start_loops(Arc::clone(&inner), shutdown.clone()));

        if let Some(rx) = discovered_rx {
            handles.push(spawn_discovered_nodes_loop(
                Arc::clone(&inner),
                rx,
                shutdown.clone(),
            ));
        }
        if let Some(rx) = get_peers_rx {
            handles.extend(spawn_get_peers_workers(
                Arc::clone(&inner),
                rx,
                shutdown.clone(),
            ));
        }
        if let Some(rx) = metadata_rx {
            handles.extend(spawn_metadata_workers(
                Arc::clone(&inner),
                rx,
                shutdown.clone(),
            ));
        }
        handles
    }
}

impl Inner {
    fn start_server(&self) -> Option<JoinHandle<()>> {
        self.server.start().map(|h| {
            tokio::spawn(async move {
                if let Err(err) = h.await {
                    debug!(error = %err, "dht server task ended");
                }
            })
        })
    }

    fn current_sought_id(&self) -> Id {
        *self
            .sought_node_id
            .read()
            .unwrap_or_else(|e| e.into_inner())
    }

    async fn send_discovered_node(&self, id: Id, addr: SocketAddr) {
        if addr.port() == 0 || id.is_zero() {
            return;
        }
        let _ = tokio::time::timeout(
            Duration::from_secs(1),
            self.discovered_tx.send(DiscoveredNode { id, addr }),
        )
        .await;
    }

    async fn send_discovered_nodes(&self, nodes: impl IntoIterator<Item = (Id, SocketAddr)>) {
        for (id, addr) in nodes {
            self.send_discovered_node(id, addr).await;
        }
    }

    async fn send_hash(&self, req: HashRequest) {
        let _ = self.get_peers_tx.send(req).await;
    }

    async fn send_metadata_request(&self, req: MetadataRequest) {
        let _ = self.metadata_tx.send(req).await;
    }
}

fn start_loops(inner: Arc<Inner>, shutdown: CancellationToken) -> Vec<JoinHandle<()>> {
    let mut handles = Vec::new();

    {
        let inner = Arc::clone(&inner);
        let shutdown = shutdown.clone();
        handles.push(tokio::spawn(async move {
            rotate_sought_node_id(inner, shutdown).await;
        }));
    }
    {
        let inner = Arc::clone(&inner);
        let shutdown = shutdown.clone();
        handles.push(tokio::spawn(async move {
            bootstrap_loop(inner, shutdown).await;
        }));
    }
    {
        let inner = Arc::clone(&inner);
        let shutdown = shutdown.clone();
        handles.push(tokio::spawn(async move {
            find_node_loop(inner, shutdown).await;
        }));
    }
    {
        let inner = Arc::clone(&inner);
        let shutdown = shutdown.clone();
        handles.push(tokio::spawn(async move {
            sample_infohashes_loop(inner, shutdown).await;
        }));
    }
    {
        let inner = Arc::clone(&inner);
        let shutdown = shutdown.clone();
        handles.push(tokio::spawn(async move {
            old_nodes_ping_loop(inner, shutdown).await;
        }));
    }
    handles
}

async fn sleep_or_shutdown(duration: Duration, shutdown: &CancellationToken) -> bool {
    tokio::select! {
        _ = tokio::time::sleep(duration) => false,
        _ = shutdown.cancelled() => true,
    }
}

async fn rotate_sought_node_id(inner: Arc<Inner>, shutdown: CancellationToken) {
    loop {
        if sleep_or_shutdown(Duration::from_secs(10), &shutdown).await {
            return;
        }
        *inner
            .sought_node_id
            .write()
            .unwrap_or_else(|e| e.into_inner()) = Id::random();
    }
}

async fn bootstrap_loop(inner: Arc<Inner>, shutdown: CancellationToken) {
    let mut interval = Duration::ZERO;
    loop {
        if sleep_or_shutdown(interval, &shutdown).await {
            return;
        }
        for raw in &inner.config.bootstrap_nodes {
            let addrs = match inner.bootstrap_resolver.resolve(raw).await {
                Ok(addrs) => addrs,
                Err(err) => {
                    warn!(node = %raw, error = %err, "failed to resolve bootstrap node");
                    continue;
                }
            };
            for addr in addrs {
                let Ok(permit) = inner.node_sem.clone().try_acquire_owned() else {
                    break;
                };
                let inner_clone = Arc::clone(&inner);
                tokio::spawn(async move {
                    let _permit = permit;
                    ping_node(inner_clone, Id::ZERO, addr).await;
                });
            }
        }
        interval = inner.config.reseed_bootstrap_nodes_interval;
    }
}

async fn ping_node(inner: Arc<Inner>, id: Id, addr: SocketAddr) {
    let res = inner.client.ping(addr).await;
    let mut node_id = id;
    let result = match res {
        Ok(response) => {
            if !id.is_zero() && id != response.id {
                Err("node responded with a mismatching ID".to_string())
            } else {
                node_id = response.id;
                Ok(())
            }
        }
        Err(err) => Err(err.to_string()),
    };
    match result {
        Ok(()) => {
            inner
                .ktable
                .put_node(node_id, addr, &[NodeOption::Responded]);
        }
        Err(reason) => {
            debug!(node_id = %node_id, %addr, %reason, "ping failed");
            if !id.is_zero() {
                inner.ktable.drop_node(id);
            } else {
                inner.ktable.drop_addr(addr.ip());
            }
        }
    }
}

async fn find_node(inner: Arc<Inner>, node: NodeSnapshot) {
    let target = inner.current_sought_id();
    match inner.client.find_node(node.addr, target).await {
        Ok(res) => {
            inner
                .ktable
                .put_node(node.id, node.addr, &[NodeOption::Responded]);
            inner
                .send_discovered_nodes(res.nodes.into_iter().map(|n| (n.id, n.addr)))
                .await;
        }
        Err(err) => {
            debug!(node_id = %node.id, addr = %node.addr, error = %err, "find_node failed");
            inner.ktable.drop_node(node.id);
        }
    }
}

async fn find_node_loop(inner: Arc<Inner>, shutdown: CancellationToken) {
    loop {
        if sleep_or_shutdown(Duration::from_secs(1), &shutdown).await {
            return;
        }
        let cutoff = SystemTime::now()
            .checked_sub(Duration::from_secs(5))
            .unwrap_or(SystemTime::UNIX_EPOCH);
        let nodes = inner.ktable.get_oldest_nodes(cutoff, 10);
        for node in nodes {
            let Ok(permit) = inner.node_sem.clone().try_acquire_owned() else {
                break;
            };
            let inner = Arc::clone(&inner);
            tokio::spawn(async move {
                let _permit = permit;
                find_node(inner, node).await;
            });
        }
    }
}

async fn sample_infohashes(inner: Arc<Inner>, node: NodeSnapshot) {
    if !node.is_sample_info_hashes_candidate(SystemTime::now()) {
        return;
    }
    let target = inner.current_sought_id();
    match inner.client.sample_infohashes(node.addr, target).await {
        Ok(res) => {
            let mut discovered_count = 0usize;
            for sample in &res.samples {
                if !inner.ignore_hashes.test_and_add(*sample) {
                    discovered_count += 1;
                    inner
                        .send_hash(HashRequest {
                            info_hash: *sample,
                            node: Some(node.addr),
                            direct_peer: None,
                        })
                        .await;
                }
            }
            let mut interval = res.interval;
            if discovered_count > 0 && interval > 300 {
                interval = 60;
            }
            let interval = interval.max(0) as u64;
            let next = SystemTime::now() + Duration::from_secs(interval);
            inner.ktable.put_node(
                node.id,
                node.addr,
                &[
                    NodeOption::Responded,
                    NodeOption::Bep51Support(true),
                    NodeOption::SampleInfoHashesRes {
                        discovered_num: discovered_count,
                        total_num: res.num.max(0) as usize,
                        next_sample_time: next,
                    },
                ],
            );
            inner
                .send_discovered_nodes(res.nodes.into_iter().map(|n| (n.id, n.addr)))
                .await;
        }
        Err(ClientError::Krpc(_)) => {
            inner.ktable.put_node(
                node.id,
                node.addr,
                &[NodeOption::Responded, NodeOption::Bep51Support(false)],
            );
        }
        Err(err) => {
            debug!(node_id = %node.id, addr = %node.addr, error = %err, "sample_infohashes failed");
            inner.ktable.drop_node(node.id);
        }
    }
}

async fn sample_infohashes_loop(inner: Arc<Inner>, shutdown: CancellationToken) {
    loop {
        if sleep_or_shutdown(Duration::from_secs(1), &shutdown).await {
            return;
        }
        let nodes = inner.ktable.get_nodes_for_sample_info_hashes(60);
        for node in nodes {
            let Ok(permit) = inner.node_sem.clone().try_acquire_owned() else {
                break;
            };
            let inner = Arc::clone(&inner);
            tokio::spawn(async move {
                let _permit = permit;
                sample_infohashes(inner, node).await;
            });
        }
    }
}

async fn old_nodes_ping_loop(inner: Arc<Inner>, shutdown: CancellationToken) {
    loop {
        if sleep_or_shutdown(inner.config.get_oldest_nodes_interval, &shutdown).await {
            return;
        }
        let cutoff = SystemTime::now()
            .checked_sub(inner.config.old_peer_threshold)
            .unwrap_or(SystemTime::UNIX_EPOCH);
        let nodes = inner.ktable.get_oldest_nodes(cutoff, 0);
        for node in nodes {
            let Ok(permit) = inner.node_sem.clone().try_acquire_owned() else {
                break;
            };
            let inner = Arc::clone(&inner);
            tokio::spawn(async move {
                let _permit = permit;
                ping_node(inner, node.id, node.addr).await;
            });
        }
    }
}

fn filter_discovered_nodes(inner: &Inner, nodes: &[DiscoveredNode]) -> Vec<DiscoveredNode> {
    let mut addrs = Vec::new();
    let mut node_by_addr = std::collections::HashMap::new();
    for node in nodes {
        if node.addr.port() == 0 {
            continue;
        }
        let ip = canonical_ip(node.addr.ip());
        if !inner.config.allow_ipv6 && matches!(ip, IpAddr::V6(_)) {
            continue;
        }
        if node_by_addr.contains_key(&ip) {
            continue;
        }
        if inner.seen_nodes.test_and_add(ip) {
            continue;
        }
        node_by_addr.insert(ip, node.clone());
        addrs.push(ip);
    }
    if addrs.is_empty() {
        return Vec::new();
    }
    let unknown: HashSet<IpAddr> = inner
        .ktable
        .filter_known_addrs(&addrs)
        .into_iter()
        .collect();
    addrs
        .into_iter()
        .filter(|addr| unknown.contains(addr))
        .filter_map(|addr| node_by_addr.get(&addr).cloned())
        .collect()
}

fn spawn_discovered_nodes_loop(
    inner: Arc<Inner>,
    mut rx: mpsc::Receiver<DiscoveredNode>,
    shutdown: CancellationToken,
) -> JoinHandle<()> {
    tokio::spawn(async move {
        loop {
            tokio::select! {
                _ = shutdown.cancelled() => return,
                recv = rx.recv() => {
                    let Some(node) = recv else { return };
                    for node in filter_discovered_nodes(inner.as_ref(), &[node]) {
                        let Ok(permit) = inner.node_sem.clone().try_acquire_owned() else {
                            break;
                        };
                        let inner = Arc::clone(&inner);
                        tokio::spawn(async move {
                            let _permit = permit;
                            ping_node(inner, node.id, node.addr).await;
                        });
                    }
                }
            }
        }
    })
}

async fn get_peers_request(inner: Arc<Inner>, req: HashRequest) {
    let Some(node_addr) = req.node else {
        if let Some(peer) = req.direct_peer {
            inner
                .send_metadata_request(MetadataRequest {
                    info_hash: req.info_hash,
                    node: None,
                    peers: vec![peer],
                })
                .await;
        }
        return;
    };
    match inner.client.get_peers(node_addr, req.info_hash).await {
        Ok(res) => {
            inner
                .ktable
                .put_node(res.id, node_addr, &[NodeOption::Responded]);
            inner
                .send_discovered_nodes(res.nodes.into_iter().map(|n| (n.id, n.addr)))
                .await;
            if res.values.is_empty() {
                return;
            }
            let hash_peers: Vec<HashPeer> = res.values.iter().map(|p| HashPeer::new(*p)).collect();
            inner.ktable.put_hash(req.info_hash, &hash_peers);
            inner
                .send_metadata_request(MetadataRequest {
                    info_hash: req.info_hash,
                    node: Some(node_addr),
                    peers: res.values,
                })
                .await;
        }
        Err(err) => {
            debug!(addr = %node_addr, error = %err, "get_peers failed");
            inner.ktable.drop_addr(node_addr.ip());
        }
    }
}

fn spawn_get_peers_workers(
    inner: Arc<Inner>,
    rx: mpsc::Receiver<HashRequest>,
    shutdown: CancellationToken,
) -> Vec<JoinHandle<()>> {
    let workers = (10 * inner.config.scaling_factor.max(1)).clamp(8, 100);
    let rx = Arc::new(tokio::sync::Mutex::new(rx));
    let mut handles = Vec::with_capacity(workers);
    for _ in 0..workers {
        let inner = Arc::clone(&inner);
        let rx = Arc::clone(&rx);
        let shutdown = shutdown.clone();
        handles.push(tokio::spawn(async move {
            loop {
                let req = tokio::select! {
                    _ = shutdown.cancelled() => return,
                    req = async {
                        let mut guard = rx.lock().await;
                        guard.recv().await
                    } => req,
                };
                let Some(req) = req else { return };
                get_peers_request(Arc::clone(&inner), req).await;
            }
        }));
    }
    handles
}

async fn fetch_metadata_request(
    inner: Arc<Inner>,
    req: MetadataRequest,
) -> Option<DiscoveredTorrent> {
    let mut seen = HashSet::new();
    let mut peers = Vec::new();
    for raw in req.peers {
        if raw.port() == 0 {
            continue;
        }
        let peer = canonical_peer_addr(raw);
        if !seen.insert(peer) {
            continue;
        }
        if inner.failed_peers.contains(peer) {
            continue;
        }
        peers.push(peer);
    }
    if peers.is_empty() {
        return None;
    }

    let budget = inner.config.meta_info_timeout;
    let started = tokio::time::Instant::now();
    let info_hash = req.info_hash;

    let race = async {
        let mut set = tokio::task::JoinSet::new();
        let mut iter = peers.into_iter();
        let spawn_next = |set: &mut tokio::task::JoinSet<(SocketAddr, Result<_, _>)>,
                          iter: &mut std::vec::IntoIter<SocketAddr>| {
            if let Some(peer) = iter.next() {
                let requester = inner.requester.clone();
                set.spawn(async move {
                    let result = requester.request(info_hash, peer).await;
                    (peer, result)
                });
            }
        };
        for _ in 0..4 {
            spawn_next(&mut set, &mut iter);
        }
        loop {
            let Some(joined) = set.join_next().await else {
                return None;
            };
            let Ok((peer, result)) = joined else {
                continue;
            };
            match result {
                Ok(resp) => {
                    set.abort_all();
                    return Some(resp);
                }
                Err(err) => {
                    debug!(%peer, error = %err, "metadata fetch failed for peer");
                    inner.failed_peers.add(peer);
                    spawn_next(&mut set, &mut iter);
                }
            }
        }
    };

    let resp = match tokio::time::timeout(budget, race).await {
        Ok(Some(resp)) => resp,
        _ => return None,
    };

    if let Err(err) = banning::check(&resp.info) {
        debug!(info_hash = %req.info_hash, error = %err, "banned metadata");
        return None;
    }

    let mut scrape = None;
    let elapsed = started.elapsed();
    if elapsed < budget {
        if let Some(node_addr) = req.node {
            if node_addr.port() > 0 {
                let remaining = budget - elapsed;
                if let Ok(Ok(scrape_res)) = tokio::time::timeout(
                    remaining,
                    inner.client.get_peers_scrape(node_addr, req.info_hash),
                )
                .await
                {
                    scrape = Some(ScrapeStats {
                        seeders: scrape_res.bf_seeders.safe_approximated_size(),
                        leechers: scrape_res.bf_peers.safe_approximated_size(),
                    });
                }
            }
        }
    }

    Some(DiscoveredTorrent {
        info_hash: req.info_hash,
        meta_info: resp.info,
        node: req.node,
        scrape,
    })
}

fn spawn_metadata_workers(
    inner: Arc<Inner>,
    rx: mpsc::Receiver<MetadataRequest>,
    shutdown: CancellationToken,
) -> Vec<JoinHandle<()>> {
    let workers = (10 * inner.config.scaling_factor.max(1)).clamp(16, 100);
    let rx = Arc::new(tokio::sync::Mutex::new(rx));
    let mut handles = Vec::with_capacity(workers);
    for _ in 0..workers {
        let inner = Arc::clone(&inner);
        let rx = Arc::clone(&rx);
        let shutdown = shutdown.clone();
        handles.push(tokio::spawn(async move {
            loop {
                let req = tokio::select! {
                    _ = shutdown.cancelled() => return,
                    req = async {
                        let mut guard = rx.lock().await;
                        guard.recv().await
                    } => req,
                };
                let Some(req) = req else { return };
                if let Some(torrent) = fetch_metadata_request(Arc::clone(&inner), req).await {
                    let _ = inner.output_tx.send(torrent).await;
                }
            }
        }));
    }
    handles
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::dht::server::ServerConfig;
    use crate::protocol::metainfo::requester::{
        new_peer_extension_bits, EXTENSION_ID_DHT, EXTENSION_ID_LTEP,
    };
    use sha1::{Digest, Sha1};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    async fn test_crawler() -> (Crawler, mpsc::Receiver<DiscoveredTorrent>) {
        let mut config = CrawlerConfig::default();
        config.scaling_factor = 1;
        config.bootstrap_nodes = Vec::new();
        config.dht_server = ServerConfig {
            addr: "127.0.0.1:0".parse().unwrap(),
            query_workers: 2,
            query_queue_size: 16,
            query_timeout: Duration::from_secs(2),
        };
        Crawler::bind(config).await.unwrap()
    }

    #[tokio::test]
    async fn filter_discovered_nodes_skips_invalid_seen_and_known() {
        let (crawler, _rx) = test_crawler().await;
        let inner = crawler.inner.as_ref();
        let addr1: SocketAddr = "192.0.2.1:6881".parse().unwrap();
        let addr2: SocketAddr = "192.0.2.2:6881".parse().unwrap();
        let known_id = Id::random();
        inner.ktable.put_node(known_id, addr2, &[]);

        let nodes = vec![
            DiscoveredNode {
                id: Id::random(),
                addr: "192.0.2.9:0".parse().unwrap(),
            },
            DiscoveredNode {
                id: Id::random(),
                addr: addr1,
            },
            DiscoveredNode {
                id: Id::random(),
                addr: addr1,
            },
            DiscoveredNode {
                id: Id::random(),
                addr: addr2,
            },
        ];
        let first = filter_discovered_nodes(inner, &nodes);
        assert_eq!(first.len(), 1);
        assert_eq!(first[0].addr, addr1);
        assert!(filter_discovered_nodes(inner, &nodes).is_empty());
    }

    #[tokio::test]
    async fn fetch_metadata_request_fetches_from_fake_peer() {
        let (crawler, _rx) = test_crawler().await;
        let info_bytes = b"d6:lengthi12345e4:name8:test.bin12:piece lengthi16384e6:pieces20:01234567890123456789ee".to_vec();
        let mut hasher = Sha1::new();
        hasher.update(&info_bytes);
        let info_hash = Id(hasher.finalize().into());
        let peer_id = Id([0x42; 20]);

        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let metadata = info_bytes.clone();
        let peer = tokio::spawn(async move {
            let (mut stream, _) = listener.accept().await.unwrap();
            let mut hs = [0u8; 68];
            stream.read_exact(&mut hs).await.unwrap();
            let mut response = Vec::new();
            response.extend_from_slice(b"\x13BitTorrent protocol");
            response.extend_from_slice(&new_peer_extension_bits(&[
                EXTENSION_ID_DHT,
                EXTENSION_ID_LTEP,
            ]));
            response.extend_from_slice(&info_hash.0);
            response.extend_from_slice(&peer_id.0);
            stream.write_all(&response).await.unwrap();

            let mut len = [0u8; 4];
            stream.read_exact(&mut len).await.unwrap();
            let mut body = vec![0u8; u32::from_be_bytes(len) as usize];
            stream.read_exact(&mut body).await.unwrap();

            let mut dict = std::collections::BTreeMap::new();
            let mut m = std::collections::BTreeMap::new();
            m.insert(
                std::borrow::Cow::Borrowed(b"ut_metadata".as_slice()),
                bendy::value::Value::Integer(1),
            );
            dict.insert(
                std::borrow::Cow::Borrowed(b"m".as_slice()),
                bendy::value::Value::Dict(m),
            );
            dict.insert(
                std::borrow::Cow::Borrowed(b"metadata_size".as_slice()),
                bendy::value::Value::Integer(metadata.len() as i64),
            );
            let mut enc = bendy::encoding::Encoder::new();
            enc.emit(&bendy::value::Value::Dict(dict)).unwrap();
            let payload = enc.get_output().unwrap();
            let mut frame = Vec::new();
            frame.extend_from_slice(&((2 + payload.len()) as u32).to_be_bytes());
            frame.push(EXTENSION_ID_LTEP);
            frame.push(0);
            frame.extend_from_slice(&payload);
            stream.write_all(&frame).await.unwrap();

            let n_pieces = metadata.len().div_ceil(16 * 1024);
            for _ in 0..n_pieces {
                let mut len = [0u8; 4];
                stream.read_exact(&mut len).await.unwrap();
                let mut body = vec![0u8; u32::from_be_bytes(len) as usize];
                stream.read_exact(&mut body).await.unwrap();
            }
            for (piece, chunk) in metadata.chunks(16 * 1024).enumerate() {
                let mut dict = std::collections::BTreeMap::new();
                dict.insert(
                    std::borrow::Cow::Borrowed(b"msg_type".as_slice()),
                    bendy::value::Value::Integer(1),
                );
                dict.insert(
                    std::borrow::Cow::Borrowed(b"piece".as_slice()),
                    bendy::value::Value::Integer(piece as i64),
                );
                let mut enc = bendy::encoding::Encoder::new();
                enc.emit(&bendy::value::Value::Dict(dict)).unwrap();
                let header = enc.get_output().unwrap();
                let body_len = 2 + header.len() + chunk.len();
                let mut frame = Vec::new();
                frame.extend_from_slice(&(body_len as u32).to_be_bytes());
                frame.push(EXTENSION_ID_LTEP);
                frame.push(1);
                frame.extend_from_slice(&header);
                frame.extend_from_slice(chunk);
                stream.write_all(&frame).await.unwrap();
            }
        });

        let res = fetch_metadata_request(
            Arc::clone(&crawler.inner),
            MetadataRequest {
                info_hash,
                node: None,
                peers: vec![addr],
            },
        )
        .await
        .unwrap();
        assert_eq!(res.info_hash, info_hash);
        assert_eq!(res.meta_info.name, "test.bin");
        assert_eq!(res.meta_info.total_length(), 12345);
        assert_eq!(res.node, None);
        peer.await.unwrap();
    }
}
