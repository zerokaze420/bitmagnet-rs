use super::error::KrpcError;
use super::scrape::ScrapeBloomFilter;
use crate::protocol::id::Id;
use bendy::decoding::{Decoder, FromBencode};
use bendy::encoding::Encoder;
use bendy::value::Value;
use std::borrow::Cow;
use std::collections::BTreeMap;
use std::fmt;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};

#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub struct NodeAddr {
    pub ip: IpAddr,
    pub port: u16,
}

impl NodeAddr {
    pub fn new(ip: IpAddr, port: u16) -> Self {
        Self { ip, port }
    }

    pub fn from_socket_addr(addr: SocketAddr) -> Self {
        Self {
            ip: addr.ip(),
            port: addr.port(),
        }
    }

    pub fn to_socket_addr(&self) -> SocketAddr {
        SocketAddr::new(self.ip, self.port)
    }

    pub fn encode_binary(&self) -> Vec<u8> {
        let mut out = Vec::with_capacity(18);
        match self.ip {
            IpAddr::V4(ip) => out.extend_from_slice(&ip.octets()),
            IpAddr::V6(ip) => out.extend_from_slice(&ip.octets()),
        }
        out.extend_from_slice(&self.port.to_be_bytes());
        out
    }

    pub fn decode_binary(bytes: &[u8]) -> Result<Self, MsgError> {
        match bytes.len() {
            6 => {
                let ip = Ipv4Addr::new(bytes[0], bytes[1], bytes[2], bytes[3]);
                let port = u16::from_be_bytes([bytes[4], bytes[5]]);
                Ok(Self {
                    ip: IpAddr::V4(ip),
                    port,
                })
            }
            18 => {
                let mut octets = [0u8; 16];
                octets.copy_from_slice(&bytes[..16]);
                let ip = Ipv6Addr::from(octets);
                let port = u16::from_be_bytes([bytes[16], bytes[17]]);
                Ok(Self {
                    ip: IpAddr::V6(ip),
                    port,
                })
            }
            n => Err(MsgError::InvalidLength(format!(
                "invalid compact node address length: {n}"
            ))),
        }
    }
}

impl fmt::Display for NodeAddr {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self.ip {
            IpAddr::V4(ip) => write!(f, "{}:{}", ip, self.port),
            IpAddr::V6(ip) => write!(f, "[{}]:{}", ip, self.port),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub struct NodeInfo {
    pub id: Id,
    pub addr: NodeAddr,
}

impl NodeInfo {
    pub fn encode_binary(&self) -> Vec<u8> {
        let mut out = Vec::with_capacity(38);
        out.extend_from_slice(&self.id.0);
        out.extend_from_slice(&self.addr.encode_binary());
        out
    }

    pub fn decode_binary(bytes: &[u8]) -> Result<Self, MsgError> {
        if bytes.len() != 26 && bytes.len() != 38 {
            return Err(MsgError::InvalidLength(format!(
                "invalid node info length: {}",
                bytes.len()
            )));
        }
        let id =
            Id::from_byte_slice(&bytes[..20]).map_err(|e| MsgError::InvalidId(e.to_string()))?;
        let addr = NodeAddr::decode_binary(&bytes[20..])?;
        Ok(Self { id, addr })
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum BencodeValue {
    Bytes(Vec<u8>),
    Integer(i64),
    List(Vec<BencodeValue>),
    Dict(BTreeMap<Vec<u8>, BencodeValue>),
}

impl BencodeValue {
    fn from_bendy(value: Value<'_>) -> Self {
        match value {
            Value::Bytes(b) => BencodeValue::Bytes(b.into_owned()),
            Value::Integer(i) => BencodeValue::Integer(i),
            Value::List(items) => {
                BencodeValue::List(items.into_iter().map(Self::from_bendy).collect())
            }
            Value::Dict(map) => BencodeValue::Dict(
                map.into_iter()
                    .map(|(k, v)| (k.into_owned(), Self::from_bendy(v)))
                    .collect(),
            ),
        }
    }

    fn to_bendy(&self) -> Value<'static> {
        match self {
            BencodeValue::Bytes(b) => Value::Bytes(Cow::Owned(b.clone())),
            BencodeValue::Integer(i) => Value::Integer(*i),
            BencodeValue::List(items) => Value::List(items.iter().map(Self::to_bendy).collect()),
            BencodeValue::Dict(map) => Value::Dict(
                map.iter()
                    .map(|(k, v)| (Cow::Owned(k.clone()), v.to_bendy()))
                    .collect(),
            ),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MsgArgs {
    pub id: Id,
    pub info_hash: Option<Id>,
    pub target: Option<Id>,
    pub token: Vec<u8>,
    pub port: Option<i64>,
    pub implied_port: bool,
    pub want: Vec<String>,
    pub noseed: i64,
    pub scrape: i64,
    pub v: Option<BencodeValue>,
    pub seq: Option<i64>,
    pub cas: Option<i64>,
    pub k: Option<[u8; 32]>,
    pub salt: Option<Vec<u8>>,
    pub sig: Option<[u8; 64]>,
}

impl Default for MsgArgs {
    fn default() -> Self {
        Self {
            id: Id::ZERO,
            info_hash: None,
            target: None,
            token: Vec::new(),
            port: None,
            implied_port: false,
            want: Vec::new(),
            noseed: 0,
            scrape: 0,
            v: None,
            seq: None,
            cas: None,
            k: None,
            salt: None,
            sig: None,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Return {
    pub id: Id,
    pub nodes: Vec<NodeInfo>,
    pub nodes6: Vec<NodeInfo>,
    pub token: Option<Vec<u8>>,
    pub values: Vec<NodeAddr>,
    pub bfsd: Option<ScrapeBloomFilter>,
    pub bfpe: Option<ScrapeBloomFilter>,
    pub interval: Option<i64>,
    pub num: Option<i64>,
    pub samples: Option<Vec<Id>>,
    pub v: Option<BencodeValue>,
    pub k: Option<[u8; 32]>,
    pub sig: Option<[u8; 64]>,
    pub seq: Option<i64>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Msg {
    pub q: Option<String>,
    pub a: Option<MsgArgs>,
    pub t: Vec<u8>,
    pub y: String,
    pub r: Option<Return>,
    pub e: Option<KrpcError>,
    pub ip: Option<NodeAddr>,
    pub ro: bool,
    pub v: Option<Vec<u8>>,
}

impl Default for Msg {
    fn default() -> Self {
        Self {
            q: None,
            a: None,
            t: Vec::new(),
            y: String::new(),
            r: None,
            e: None,
            ip: None,
            ro: false,
            v: None,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RecvMsg {
    pub msg: Msg,
    pub from: NodeAddr,
}

impl RecvMsg {
    pub fn announce_port(&self) -> u16 {
        let mut port = self.from.port;
        if let Some(args) = self.msg.a.as_ref() {
            if !args.implied_port {
                if let Some(p) = args.port {
                    if (1..=65535).contains(&p) {
                        port = p as u16;
                    }
                }
            }
        }
        port
    }
}

#[derive(Debug, thiserror::Error)]
pub enum MsgError {
    #[error("bencode error: {0}")]
    Bencode(String),
    #[error("invalid length: {0}")]
    InvalidLength(String),
    #[error("invalid id: {0}")]
    InvalidId(String),
    #[error("unexpected bencode type: {0}")]
    UnexpectedType(String),
    #[error("missing required field: {0}")]
    MissingField(String),
}

fn dict_val<'a, 'b>(dict: &'a BTreeMap<Vec<u8>, Value<'b>>, key: &str) -> Option<&'a Value<'b>> {
    dict.get(key.as_bytes())
}

fn take_dict(value: Value<'_>) -> Result<BTreeMap<Vec<u8>, Value<'static>>, MsgError> {
    match value {
        Value::Dict(dict) => Ok(dict
            .into_iter()
            .map(|(k, v)| (k.into_owned(), v.into_owned()))
            .collect()),
        other => Err(MsgError::UnexpectedType(format!(
            "expected dict, got {other:?}"
        ))),
    }
}

fn value_bytes(value: &Value<'_>) -> Result<Vec<u8>, MsgError> {
    match value {
        Value::Bytes(b) => Ok(b.to_vec()),
        other => Err(MsgError::UnexpectedType(format!(
            "expected bytes, got {other:?}"
        ))),
    }
}

fn value_string(value: &Value<'_>) -> Result<String, MsgError> {
    let bytes = value_bytes(value)?;
    String::from_utf8(bytes).map_err(|e| MsgError::UnexpectedType(e.to_string()))
}

fn value_int(value: &Value<'_>) -> Result<i64, MsgError> {
    match value {
        Value::Integer(i) => Ok(*i),
        other => Err(MsgError::UnexpectedType(format!(
            "expected integer, got {other:?}"
        ))),
    }
}

fn value_list(value: &Value<'_>) -> Result<Vec<Value<'static>>, MsgError> {
    match value {
        Value::List(items) => Ok(items.clone().into_iter().map(|v| v.into_owned()).collect()),
        other => Err(MsgError::UnexpectedType(format!(
            "expected list, got {other:?}"
        ))),
    }
}

fn value_id(value: &Value<'_>) -> Result<Id, MsgError> {
    let bytes = value_bytes(value)?;
    Id::from_byte_slice(&bytes).map_err(|e| MsgError::InvalidId(e.to_string()))
}

fn value_fixed<const N: usize>(value: &Value<'_>, name: &str) -> Result<[u8; N], MsgError> {
    let bytes = value_bytes(value)?;
    bytes
        .try_into()
        .map_err(|_| MsgError::InvalidLength(format!("{name} must be {N} bytes")))
}

fn value_bencode(value: &Value<'_>) -> BencodeValue {
    BencodeValue::from_bendy(value.clone())
}

fn bytes_value(bytes: impl Into<Vec<u8>>) -> Value<'static> {
    Value::Bytes(Cow::Owned(bytes.into()))
}

fn str_value(s: impl AsRef<str>) -> Value<'static> {
    bytes_value(s.as_ref().as_bytes().to_vec())
}

impl Default for Return {
    fn default() -> Self {
        Self {
            id: Id::ZERO,
            nodes: Vec::new(),
            nodes6: Vec::new(),
            token: None,
            values: Vec::new(),
            bfsd: None,
            bfpe: None,
            interval: None,
            num: None,
            samples: None,
            v: None,
            k: None,
            sig: None,
            seq: None,
        }
    }
}

impl MsgArgs {
    fn to_value(&self) -> Value<'static> {
        let mut map: BTreeMap<Cow<'static, [u8]>, Value<'static>> = BTreeMap::new();
        let mut put = |k: &'static str, v: Value<'static>| {
            map.insert(Cow::Owned(k.as_bytes().to_vec()), v);
        };
        put("id", bytes_value(self.id.0.to_vec()));
        if let Some(ih) = self.info_hash.filter(|v| !v.is_zero()) {
            put("info_hash", bytes_value(ih.0.to_vec()));
        }
        if let Some(t) = self.target.filter(|v| !v.is_zero()) {
            put("target", bytes_value(t.0.to_vec()));
        }
        if !self.token.is_empty() {
            put("token", bytes_value(self.token.clone()));
        }
        if let Some(port) = self.port {
            put("port", Value::Integer(port));
        }
        if self.implied_port {
            put("implied_port", Value::Integer(1));
        }
        if !self.want.is_empty() {
            put(
                "want",
                Value::List(self.want.iter().map(str_value).collect()),
            );
        }
        if self.noseed != 0 {
            put("noseed", Value::Integer(self.noseed));
        }
        if self.scrape != 0 {
            put("scrape", Value::Integer(self.scrape));
        }
        if let Some(v) = &self.v {
            put("v", v.to_bendy());
        }
        if let Some(seq) = self.seq {
            put("seq", Value::Integer(seq));
        }
        if let Some(cas) = self.cas.filter(|v| *v != 0) {
            put("cas", Value::Integer(cas));
        }
        if let Some(k) = self.k {
            put("k", bytes_value(k.to_vec()));
        }
        if let Some(salt) = &self.salt {
            if !salt.is_empty() {
                put("salt", bytes_value(salt.clone()));
            }
        }
        if let Some(sig) = self.sig {
            put("sig", bytes_value(sig.to_vec()));
        }
        Value::Dict(map)
    }

    fn from_dict(dict: &BTreeMap<Vec<u8>, Value<'static>>) -> Result<Self, MsgError> {
        let mut args = MsgArgs::default();
        if let Some(v) = dict_val(dict, "id") {
            args.id = value_id(v)?;
        } else {
            return Err(MsgError::MissingField("a.id".to_string()));
        }
        if let Some(v) = dict_val(dict, "info_hash") {
            if !matches!(v, Value::Bytes(b) if b.is_empty()) {
                args.info_hash = Some(value_id(v)?);
            }
        }
        if let Some(v) = dict_val(dict, "target") {
            if !matches!(v, Value::Bytes(b) if b.is_empty()) {
                args.target = Some(value_id(v)?);
            }
        }
        if let Some(v) = dict_val(dict, "token") {
            args.token = value_bytes(v)?;
        }
        if let Some(v) = dict_val(dict, "port") {
            args.port = Some(value_int(v)?);
        }
        if let Some(v) = dict_val(dict, "implied_port") {
            args.implied_port = value_int(v)? != 0;
        }
        if let Some(v) = dict_val(dict, "want") {
            let mut want = Vec::new();
            for item in value_list(v)? {
                want.push(value_string(&item)?);
            }
            args.want = want;
        }
        if let Some(v) = dict_val(dict, "noseed") {
            args.noseed = value_int(v)?;
        }
        if let Some(v) = dict_val(dict, "scrape") {
            args.scrape = value_int(v)?;
        }
        if let Some(v) = dict_val(dict, "v") {
            args.v = Some(value_bencode(v));
        }
        if let Some(v) = dict_val(dict, "seq") {
            args.seq = Some(value_int(v)?);
        }
        if let Some(v) = dict_val(dict, "cas") {
            args.cas = Some(value_int(v)?);
        }
        if let Some(v) = dict_val(dict, "k") {
            args.k = Some(value_fixed::<32>(v, "k")?);
        }
        if let Some(v) = dict_val(dict, "salt") {
            args.salt = Some(value_bytes(v)?);
        }
        if let Some(v) = dict_val(dict, "sig") {
            args.sig = Some(value_fixed::<64>(v, "sig")?);
        }
        Ok(args)
    }
}

impl Return {
    fn to_value(&self) -> Value<'static> {
        let mut map: BTreeMap<Cow<'static, [u8]>, Value<'static>> = BTreeMap::new();
        let mut put = |k: &'static str, v: Value<'static>| {
            map.insert(Cow::Owned(k.as_bytes().to_vec()), v);
        };
        put("id", bytes_value(self.id.0.to_vec()));
        if !self.nodes.is_empty() {
            let mut raw = Vec::with_capacity(self.nodes.len() * 26);
            for n in &self.nodes {
                let ip4 = match n.addr.ip {
                    IpAddr::V4(v4) => Some(v4),
                    IpAddr::V6(v6) => v6.to_ipv4_mapped(),
                };
                if let Some(v4) = ip4 {
                    let fixed = NodeInfo {
                        id: n.id,
                        addr: NodeAddr::new(IpAddr::V4(v4), n.addr.port),
                    };
                    raw.extend_from_slice(&fixed.encode_binary());
                }
            }
            put("nodes", bytes_value(raw));
        }
        if !self.nodes6.is_empty() {
            let mut raw = Vec::with_capacity(self.nodes6.len() * 38);
            for n in &self.nodes6 {
                if let IpAddr::V6(_) = n.addr.ip {
                    raw.extend_from_slice(&n.encode_binary());
                }
            }
            put("nodes6", bytes_value(raw));
        }
        if let Some(token) = &self.token {
            put("token", bytes_value(token.clone()));
        }
        if !self.values.is_empty() {
            put(
                "values",
                Value::List(
                    self.values
                        .iter()
                        .map(|v| bytes_value(v.encode_binary()))
                        .collect(),
                ),
            );
        }
        if let Some(bf) = &self.bfsd {
            put("BFsd", bytes_value(bf.0.to_vec()));
        }
        if let Some(bf) = &self.bfpe {
            put("BFpe", bytes_value(bf.0.to_vec()));
        }
        if let Some(interval) = self.interval {
            put("interval", Value::Integer(interval));
        }
        if let Some(num) = self.num {
            put("num", Value::Integer(num));
        }
        if let Some(samples) = &self.samples {
            let mut raw = Vec::with_capacity(samples.len() * 20);
            for s in samples {
                raw.extend_from_slice(&s.0);
            }
            put("samples", bytes_value(raw));
        }
        if let Some(v) = &self.v {
            put("v", v.to_bendy());
        }
        if let Some(k) = self.k {
            put("k", bytes_value(k.to_vec()));
        }
        if let Some(sig) = self.sig {
            put("sig", bytes_value(sig.to_vec()));
        }
        if let Some(seq) = self.seq {
            put("seq", Value::Integer(seq));
        }
        Value::Dict(map)
    }

    fn from_dict(dict: &BTreeMap<Vec<u8>, Value<'static>>) -> Result<Self, MsgError> {
        let mut ret = Return::default();
        if let Some(v) = dict_val(dict, "id") {
            ret.id = value_id(v)?;
        }
        if let Some(v) = dict_val(dict, "nodes") {
            let raw = value_bytes(v)?;
            ret.nodes = decode_node_slice(&raw, 26)?;
        }
        if let Some(v) = dict_val(dict, "nodes6") {
            let raw = value_bytes(v)?;
            ret.nodes6 = decode_node_slice(&raw, 38)?;
        }
        if let Some(v) = dict_val(dict, "token") {
            ret.token = Some(value_bytes(v)?);
        }
        if let Some(v) = dict_val(dict, "values") {
            let mut values = Vec::new();
            for item in value_list(v)? {
                values.push(NodeAddr::decode_binary(&value_bytes(&item)?)?);
            }
            ret.values = values;
        }
        if let Some(v) = dict_val(dict, "BFsd") {
            let raw: [u8; 256] = value_fixed::<256>(v, "BFsd")?;
            ret.bfsd = Some(ScrapeBloomFilter::from_bytes(raw));
        }
        if let Some(v) = dict_val(dict, "BFpe") {
            let raw: [u8; 256] = value_fixed::<256>(v, "BFpe")?;
            ret.bfpe = Some(ScrapeBloomFilter::from_bytes(raw));
        }
        if let Some(v) = dict_val(dict, "interval") {
            ret.interval = Some(value_int(v)?);
        }
        if let Some(v) = dict_val(dict, "num") {
            ret.num = Some(value_int(v)?);
        }
        if let Some(v) = dict_val(dict, "samples") {
            let raw = value_bytes(v)?;
            if raw.len() % 20 != 0 {
                return Err(MsgError::InvalidLength(format!(
                    "samples length {} is not a multiple of 20",
                    raw.len()
                )));
            }
            let mut samples = Vec::with_capacity(raw.len() / 20);
            for chunk in raw.chunks_exact(20) {
                samples.push(
                    Id::from_byte_slice(chunk).map_err(|e| MsgError::InvalidId(e.to_string()))?,
                );
            }
            ret.samples = Some(samples);
        }
        if let Some(v) = dict_val(dict, "v") {
            ret.v = Some(value_bencode(v));
        }
        if let Some(v) = dict_val(dict, "k") {
            ret.k = Some(value_fixed::<32>(v, "k")?);
        }
        if let Some(v) = dict_val(dict, "sig") {
            ret.sig = Some(value_fixed::<64>(v, "sig")?);
        }
        if let Some(v) = dict_val(dict, "seq") {
            ret.seq = Some(value_int(v)?);
        }
        Ok(ret)
    }
}

fn decode_node_slice(raw: &[u8], elem_size: usize) -> Result<Vec<NodeInfo>, MsgError> {
    if raw.len() % elem_size != 0 {
        return Err(MsgError::InvalidLength(format!(
            "compact node length {} is not a multiple of {}",
            raw.len(),
            elem_size
        )));
    }
    let mut nodes = Vec::with_capacity(raw.len() / elem_size);
    for chunk in raw.chunks_exact(elem_size) {
        nodes.push(NodeInfo::decode_binary(chunk)?);
    }
    Ok(nodes)
}

impl Msg {
    pub fn encode(&self) -> Result<Vec<u8>, MsgError> {
        let mut map: BTreeMap<Cow<'static, [u8]>, Value<'static>> = BTreeMap::new();
        let mut put = |k: &'static str, v: Value<'static>| {
            map.insert(Cow::Owned(k.as_bytes().to_vec()), v);
        };
        if let Some(q) = &self.q {
            if !q.is_empty() {
                put("q", str_value(q));
            }
        }
        if let Some(a) = &self.a {
            put("a", a.to_value());
        }
        put("t", bytes_value(self.t.clone()));
        put("y", str_value(&self.y));
        if let Some(r) = &self.r {
            put("r", r.to_value());
        }
        if let Some(e) = &self.e {
            put(
                "e",
                Value::List(vec![
                    Value::Integer(e.code),
                    bytes_value(e.msg.as_bytes().to_vec()),
                ]),
            );
        }
        if let Some(ip) = &self.ip {
            if ip.port != 0 || !ip.ip.is_unspecified() {
                put("ip", bytes_value(ip.encode_binary()));
            }
        }
        if self.ro {
            put("ro", Value::Integer(1));
        }
        if let Some(client_id) = &self.v {
            put("v", bytes_value(client_id.clone()));
        }
        let value = Value::Dict(map);
        let mut encoder = Encoder::new();
        encoder
            .emit(&value)
            .map_err(|e| MsgError::Bencode(e.to_string()))?;
        encoder
            .get_output()
            .map_err(|e| MsgError::Bencode(e.to_string()))
    }

    pub fn decode(bytes: &[u8]) -> Result<Self, MsgError> {
        let mut decoder = Decoder::new(bytes).with_max_depth(8);
        let object = decoder
            .next_object()
            .map_err(|e| MsgError::Bencode(e.to_string()))?
            .ok_or_else(|| MsgError::Bencode("empty bencode input".to_string()))?;
        let value = <Value<'_> as FromBencode>::decode_bencode_object(object)
            .map_err(|e| MsgError::Bencode(e.to_string()))?;
        if decoder
            .next_object()
            .map_err(|e| MsgError::Bencode(e.to_string()))?
            .is_some()
        {
            return Err(MsgError::Bencode(
                "trailing bytes after bencode object".to_string(),
            ));
        }
        let dict = take_dict(value)?;
        let mut msg = Msg::default();
        if let Some(v) = dict_val(&dict, "q") {
            msg.q = Some(value_string(v)?);
        }
        if let Some(v) = dict_val(&dict, "a") {
            let a_dict = take_dict(v.clone())?;
            msg.a = Some(MsgArgs::from_dict(&a_dict)?);
        }
        if let Some(v) = dict_val(&dict, "t") {
            msg.t = value_bytes(v)?;
        }
        if let Some(v) = dict_val(&dict, "y") {
            msg.y = value_string(v)?;
        } else {
            msg.y = String::new();
        }
        if let Some(v) = dict_val(&dict, "r") {
            let r_dict = take_dict(v.clone())?;
            msg.r = Some(Return::from_dict(&r_dict)?);
        }
        if let Some(v) = dict_val(&dict, "e") {
            msg.e = Some(decode_error(v)?);
        }
        if let Some(v) = dict_val(&dict, "ip") {
            msg.ip = Some(NodeAddr::decode_binary(&value_bytes(v)?)?);
        }
        if let Some(v) = dict_val(&dict, "ro") {
            msg.ro = value_int(v)? != 0;
        }
        if let Some(v) = dict_val(&dict, "v") {
            msg.v = Some(value_bytes(v)?);
        }
        Ok(msg)
    }
}

fn decode_error(value: &Value<'_>) -> Result<KrpcError, MsgError> {
    match value {
        Value::List(items) => {
            if items.len() < 2 {
                return Err(MsgError::UnexpectedType("error list too short".to_string()));
            }
            let code = value_int(&items[0])?;
            let msg = value_string(&items[1])?;
            Ok(KrpcError::new(code, msg))
        }
        Value::Bytes(b) => {
            let msg = String::from_utf8(b.to_vec())
                .map_err(|e| MsgError::UnexpectedType(e.to_string()))?;
            Ok(KrpcError::new(0, msg))
        }
        other => Err(MsgError::UnexpectedType(format!(
            "unexpected error value: {other:?}"
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::dht::error::ErrorCode;
    use crate::protocol::dht::{Y_ERROR, Y_QUERY, Y_RESPONSE};
    use std::net::{Ipv4Addr, Ipv6Addr};

    fn roundtrip(msg: Msg, expected: &[u8]) {
        let encoded = msg.encode().unwrap();
        assert_eq!(encoded, expected);
        let decoded = Msg::decode(&encoded).unwrap();
        assert_eq!(decoded, msg);
    }

    #[test]
    fn bep51_and_basic_messages_match_go_vectors() {
        roundtrip(
            Msg {
                y: Y_RESPONSE.to_string(),
                t: b"hello".to_vec(),
                r: Some(Return {
                    id: Id::from_raw_string("hellohellohellohello").unwrap(),
                    interval: Some(420),
                    samples: Some(Vec::new()),
                    ..Default::default()
                }),
                ..Default::default()
            },
            b"d1:rd2:id20:hellohellohellohello8:intervali420e7:samples0:e1:t5:hello1:y1:re",
        );
        roundtrip(Msg::default(), b"d1:t0:1:y0:e");
        roundtrip(
            Msg {
                y: Y_QUERY.to_string(),
                q: Some("ping".to_string()),
                t: b"hi".to_vec(),
                ..Default::default()
            },
            b"d1:q4:ping1:t2:hi1:y1:qe",
        );
        roundtrip(
            Msg {
                y: Y_ERROR.to_string(),
                t: b"42".to_vec(),
                e: Some(KrpcError::new(200, "fuck")),
                ..Default::default()
            },
            b"d1:eli200e4:fucke1:t2:421:y1:ee",
        );
    }

    #[test]
    fn readonly_encoding_matches_go() {
        let encoded = Msg {
            ro: true,
            ..Default::default()
        }
        .encode()
        .unwrap();
        assert_eq!(encoded, b"d2:roi1e1:t0:1:y0:e");
        let encoded_false = Msg::default().encode().unwrap();
        assert_eq!(encoded_false, b"d1:t0:1:y0:e");
        let decoded = Msg::decode(b"d2:roi1ee").unwrap();
        assert!(decoded.ro);
        let decoded_zero = Msg::decode(b"d2:roi0ee").unwrap();
        assert!(!decoded_zero.ro);
    }

    #[test]
    fn compact_nodes_and_values_roundtrip() {
        let node = NodeInfo {
            id: Id::ZERO,
            addr: NodeAddr::new(IpAddr::V4(Ipv4Addr::new(1, 2, 3, 4)), 0x1234),
        };
        let msg = Msg {
            y: Y_RESPONSE.to_string(),
            t: b"\x8c%".to_vec(),
            r: Some(Return {
                nodes: vec![node],
                ..Default::default()
            }),
            ..Default::default()
        };
        let encoded = msg.encode().unwrap();
        let expected = b"d1:rd2:id20:\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x005:nodes26:\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x01\x02\x03\x04\x124e1:t2:\x8c%1:y1:re";
        assert_eq!(encoded, expected);
        assert_eq!(Msg::decode(expected).unwrap(), msg);

        let values_msg = Msg {
            y: Y_RESPONSE.to_string(),
            t: b"\x8c%".to_vec(),
            r: Some(Return {
                values: vec![NodeAddr::new(IpAddr::V4(Ipv4Addr::new(1, 2, 3, 4)), 0x5678)],
                ..Default::default()
            }),
            ..Default::default()
        };
        roundtrip(
            values_msg,
            b"d1:rd2:id20:\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x006:valuesl6:\x01\x02\x03\x04\x56\x78ee1:t2:\x8c%1:y1:re",
        );
    }

    #[test]
    fn bep44_fields_roundtrip() {
        let mut k = [0u8; 32];
        let mut sig = [0u8; 64];
        for (i, b) in k.iter_mut().enumerate() {
            *b = i as u8;
        }
        for (i, b) in sig.iter_mut().enumerate() {
            *b = (i + 1) as u8;
        }
        let msg = Msg {
            a: Some(MsgArgs {
                seq: Some(0),
                k: Some(k),
                sig: Some(sig),
                ..Default::default()
            }),
            ..Default::default()
        };
        let encoded = msg.encode().unwrap();
        assert_eq!(Msg::decode(&encoded).unwrap(), msg);

        let ret_msg = Msg {
            r: Some(Return {
                v: Some(BencodeValue::List(vec![
                    BencodeValue::Bytes(b"tee".to_vec()),
                    BencodeValue::Bytes(b"hee".to_vec()),
                ])),
                seq: Some(0),
                k: Some(k),
                sig: Some(sig),
                ..Default::default()
            }),
            ..Default::default()
        };
        let encoded = ret_msg.encode().unwrap();
        assert_eq!(Msg::decode(&encoded).unwrap(), ret_msg);
    }

    #[test]
    fn rejects_bad_error_and_trailing_bytes() {
        let err = Msg::decode(b"d1:el5:helloe1:t0:1:y1:ee").unwrap_err();
        assert!(matches!(err, MsgError::UnexpectedType(_)));
        assert!(Msg::decode(b"d1:t0:1:y0:eextra").is_err());
    }

    #[test]
    fn bep33_bloom_filter_roundtrips() {
        let msg = Msg {
            r: Some(Return {
                bfsd: Some(ScrapeBloomFilter([1u8; 256])),
                bfpe: Some(ScrapeBloomFilter([2u8; 256])),
                ..Default::default()
            }),
            ..Default::default()
        };
        let encoded = msg.encode().unwrap();
        assert_eq!(Msg::decode(&encoded).unwrap(), msg);
    }

    #[test]
    fn node_info_lengths_are_validated() {
        for len in [0usize, 1, 20, 25, 27, 37, 39] {
            assert!(NodeInfo::decode_binary(&vec![0u8; len]).is_err());
        }
        let v6 = NodeAddr::new(
            IpAddr::V6(Ipv6Addr::new(0x2001, 0xdb8, 0, 0, 0, 0, 0, 1)),
            6881,
        );
        let raw = v6.encode_binary();
        assert_eq!(NodeAddr::decode_binary(&raw).unwrap(), v6);
        assert_eq!(ErrorCode::METHOD_UNKNOWN, 204);
    }
}
