use crate::auth;
use crate::oidc::{sign_session_with_secret, verify_session_with_secret, AuthSession, OidcClient};
use axum::body::Bytes;
use axum::extract::{Path, RawQuery, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Redirect, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use serde_json::{json, Value};
use sqlx::{PgPool, Row};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use tokio_util::sync::CancellationToken;
use tower_http::compression::CompressionLayer;

mod webui_assets {
    include!(concat!(env!("OUT_DIR"), "/webui_assets.rs"));
}

#[derive(Clone, Debug)]
pub struct HttpConfig {
    pub local_address: String,
    pub base_path: String,
    pub webui_dir: Option<PathBuf>,
}

impl Default for HttpConfig {
    fn default() -> Self {
        Self {
            local_address: ":3333".to_string(),
            base_path: String::new(),
            webui_dir: None,
        }
    }
}

impl HttpConfig {
    pub fn normalized_base_path(&self) -> String {
        normalize_base_path(&self.base_path)
    }
}

pub fn normalize_base_path(raw: &str) -> String {
    let trimmed = raw.trim().trim_matches('/');
    if trimmed.is_empty() {
        String::new()
    } else {
        format!("/{trimmed}")
    }
}

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub base_path: String,
    pub webui_dir: Option<PathBuf>,
    pub oidc: Option<Arc<OidcClient>>,
    pub session_secret: Vec<u8>,
    pub local_auth_enabled: bool,
}

impl AppState {
    fn auth_required(&self) -> bool {
        self.oidc.is_some() || self.local_auth_enabled
    }
}

pub fn build_router(state: AppState) -> Router {
    let core = Router::new()
        .route("/", get(root_redirect))
        .route("/status", get(status))
        .route("/metrics", get(metrics))
        .route("/graphql", get(graphql_get).post(graphql_post))
        .route("/torznab/api", get(torznab_api))
        .route("/torznab/{profile}/api", get(torznab_api_profile))
        .route("/import", post(import))
        .route("/webui", get(webui_redirect))
        .route("/webui/", get(webui_index))
        .route("/webui/{*path}", get(webui_file))
        .route("/auth/providers", get(auth_providers))
        .route("/auth/oidc/login", get(auth_oidc_login))
        .route("/auth/oidc/callback", get(auth_oidc_callback))
        .route("/auth/me", get(auth_me))
        .route("/auth/logout", post(auth_logout))
        .layer(middleware::from_fn_with_state(
            state.clone(),
            auth_middleware,
        ))
        .layer(middleware::from_fn(security_headers))
        .layer(CompressionLayer::new())
        .with_state(state.clone());
    if state.base_path.is_empty() {
        core
    } else {
        Router::new()
            .merge(core.clone())
            .nest(&state.base_path, core)
    }
}

async fn security_headers(req: axum::extract::Request, next: Next) -> Response {
    let mut response = next.run(req).await;
    let headers = response.headers_mut();
    headers.insert(
        "x-content-type-options",
        HeaderValue::from_static("nosniff"),
    );
    headers.insert("x-frame-options", HeaderValue::from_static("SAMEORIGIN"));
    headers.insert(
        "referrer-policy",
        HeaderValue::from_static("strict-origin-when-cross-origin"),
    );
    headers.insert(
        "permissions-policy",
        HeaderValue::from_static("geolocation=(), microphone=(), camera=()"),
    );
    response
}

async fn root_redirect(State(state): State<AppState>) -> Redirect {
    Redirect::to(&format!("{}/webui/", state.base_path))
}

async fn webui_redirect(State(state): State<AppState>) -> Redirect {
    Redirect::to(&format!("{}/webui/", state.base_path))
}

async fn status(State(state): State<AppState>) -> Json<Value> {
    let db_ok = sqlx::query_scalar::<_, i32>("SELECT 1")
        .fetch_one(&state.pool)
        .await
        .is_ok();
    let torrents: i64 = sqlx::query_scalar("SELECT count(*) FROM torrents")
        .fetch_one(&state.pool)
        .await
        .unwrap_or(0);
    let contents: i64 = sqlx::query_scalar("SELECT count(*) FROM torrent_contents")
        .fetch_one(&state.pool)
        .await
        .unwrap_or(0);
    Json(json!({
        "version": env!("CARGO_PKG_VERSION"),
        "status": if db_ok { "ok" } else { "degraded" },
        "health": { "status": if db_ok { "up" } else { "down" } },
        "torrents": torrents,
        "torrentContents": contents,
    }))
}

async fn metrics(State(state): State<AppState>) -> String {
    let torrents: i64 = sqlx::query_scalar("SELECT count(*) FROM torrents")
        .fetch_one(&state.pool)
        .await
        .unwrap_or(0);
    let contents: i64 = sqlx::query_scalar("SELECT count(*) FROM torrent_contents")
        .fetch_one(&state.pool)
        .await
        .unwrap_or(0);
    let files: i64 = sqlx::query_scalar("SELECT count(*) FROM torrent_files")
        .fetch_one(&state.pool)
        .await
        .unwrap_or(0);
    format!(
        "# HELP bitmagnet_torrents_total Total torrents indexed\n# TYPE bitmagnet_torrents_total gauge\nbitmagnet_torrents_total {torrents}\nbitmagnet_torrent_contents_total {contents}\nbitmagnet_torrent_files_total {files}\n"
    )
}

async fn graphql_get() -> impl IntoResponse {
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "text/html; charset=utf-8")],
        "<!doctype html><html><body><h1>bitmagnet GraphQL</h1><p>POST GraphQL queries to this endpoint.</p></body></html>",
    )
}

async fn graphql_post(State(state): State<AppState>, headers: HeaderMap, body: Bytes) -> Response {
    let payload: Value = match serde_json::from_slice(&body) {
        Ok(v) => v,
        Err(err) => {
            return Json(json!({ "errors": [{ "message": err.to_string() }] })).into_response();
        }
    };
    let query = payload
        .get("query")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let variables = payload
        .get("variables")
        .cloned()
        .unwrap_or_else(|| json!({}));
    let lower = query.to_ascii_lowercase();
    let current_session = session_from_headers(&state, &headers);
    let allows_anonymous = lower.contains("login")
        || lower.contains("setupinitialadmin")
        || (lower.contains("auth")
            && (lower.contains("status") || lower.contains("me") || lower.contains("version")))
        || lower.contains("authstatus")
        || lower.contains("authme");
    if state.auth_required() && current_session.is_none() && !allows_anonymous {
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "errors": [{ "message": "unauthorized" }] })),
        )
            .into_response();
    }
    let mut data = serde_json::Map::new();

    if lower.contains("torrentcontent") {
        let input = variables
            .get("input")
            .or_else(|| variables.get("search"))
            .cloned()
            .unwrap_or_else(|| json!({}));
        match graphql_search(&state.pool, &input).await {
            Ok(v) => {
                data.insert("torrentContent".to_string(), json!({ "search": v }));
            }
            Err(err) => {
                return Json(json!({ "errors": [{ "message": err.to_string() }] })).into_response();
            }
        }
    }

    if lower.contains("health") {
        let ok = sqlx::query_scalar::<_, i32>("SELECT 1")
            .fetch_one(&state.pool)
            .await
            .is_ok();
        let status = if ok { "up" } else { "down" };
        data.insert(
            "health".to_string(),
            json!({
                "status": status,
                "checks": [{
                    "key": "postgres",
                    "status": status,
                    "timestamp": Utc::now().to_rfc3339(),
                    "error": null
                }]
            }),
        );
    }

    if lower.contains("workers") {
        data.insert(
            "workers".to_string(),
            json!({ "listAll": { "workers": [
                { "key": "dht_crawler", "started": true },
                { "key": "http_server", "started": true }
            ] } }),
        );
    }

    if lower.contains("version") {
        data.insert("version".to_string(), json!(env!("CARGO_PKG_VERSION")));
    }

    if lower.contains("setupinitialadmin") {
        let username = variables
            .get("username")
            .or_else(|| variables.get("input").and_then(|i| i.get("username")))
            .and_then(Value::as_str)
            .unwrap_or_default();
        let password = variables
            .get("password")
            .or_else(|| variables.get("input").and_then(|i| i.get("password")))
            .and_then(Value::as_str)
            .unwrap_or_default();
        match auth::setup_initial_admin(&state.pool, username, password).await {
            Ok(session) => {
                let token = sign_session_with_secret(&state.session_secret, &session)
                    .map_err(|e| e.to_string())
                    .unwrap_or_default();
                data.insert(
                    "auth".to_string(),
                    json!({
                        "setupInitialAdmin": {
                            "token": token,
                            "user": auth::user_json_from_session(&session)
                        }
                    }),
                );
            }
            Err(err) => {
                return Json(json!({ "errors": [{ "message": err.to_string() }] })).into_response();
            }
        }
    } else if lower.contains("login") && lower.contains("auth") {
        let username = variables
            .get("username")
            .or_else(|| variables.get("input").and_then(|i| i.get("username")))
            .and_then(Value::as_str)
            .unwrap_or_default();
        let password = variables
            .get("password")
            .or_else(|| variables.get("input").and_then(|i| i.get("password")))
            .and_then(Value::as_str)
            .unwrap_or_default();
        match auth::local_login(&state.pool, username, password).await {
            Ok(session) => {
                let token = sign_session_with_secret(&state.session_secret, &session)
                    .map_err(|e| e.to_string())
                    .unwrap_or_default();
                data.insert(
                    "auth".to_string(),
                    json!({
                        "login": {
                            "token": token,
                            "user": auth::user_json_from_session(&session)
                        }
                    }),
                );
            }
            Err(err) => {
                return Json(json!({ "errors": [{ "message": err.to_string() }] })).into_response();
            }
        }
    } else if lower.contains("createuser") && lower.contains("auth") {
        let input = variables.get("input").cloned().unwrap_or_else(|| json!({}));
        let username = input
            .get("username")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let password = input
            .get("password")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let role = input
            .get("role")
            .and_then(Value::as_str)
            .unwrap_or("read_only");
        match auth::create_user(&state.pool, username, password, role).await {
            Ok(session) => {
                data.insert(
                    "auth".to_string(),
                    json!({ "createUser": auth::user_json_from_session(&session) }),
                );
            }
            Err(err) => {
                return Json(json!({ "errors": [{ "message": err.to_string() }] })).into_response();
            }
        }
    } else if lower.contains("auth") {
        let session = current_session;
        let enabled = state.auth_required();
        let authenticated = session.is_some() || !enabled;
        let role = session.as_ref().map(|s| s.role.clone()).unwrap_or_else(|| {
            if enabled {
                "read_only".to_string()
            } else {
                "admin".to_string()
            }
        });
        let username = session
            .as_ref()
            .map(|s| s.username.clone())
            .unwrap_or_default();
        let auth_method = session
            .as_ref()
            .map(|s| s.auth_method.clone())
            .unwrap_or_else(|| {
                if enabled {
                    "none".to_string()
                } else {
                    "disabled".to_string()
                }
            });
        let has_users = auth::count_users(&state.pool).await > 0;
        let users = if lower.contains("users") {
            auth::list_users(&state.pool).await
        } else {
            Vec::new()
        };
        data.insert(
            "auth".to_string(),
            json!({
                "status": {
                    "enabled": enabled,
                    "allowAnonymousRead": false,
                    "hasUsers": has_users,
                    "proxyEnabled": false
                },
                "me": {
                    "authenticated": authenticated,
                    "authMethod": auth_method,
                    "role": role,
                    "username": username,
                    "user": null
                },
                "users": users,
                "apiKeys": []
            }),
        );
    }

    if lower.contains("listsources")
        || lower.contains("suggesttags")
        || lower.contains("files(")
        || (lower.contains("metrics") && lower.contains("torrent"))
    {
        let mut torrent_map = data
            .get("torrent")
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default();
        if lower.contains("listsources") {
            let sources: Vec<(String, String)> =
                sqlx::query_as("SELECT key, name FROM torrent_sources ORDER BY key")
                    .fetch_all(&state.pool)
                    .await
                    .unwrap_or_default();
            let list: Vec<Value> = sources
                .into_iter()
                .map(|(key, name)| json!({ "key": key, "name": name }))
                .collect();
            torrent_map.insert("listSources".to_string(), json!({ "sources": list }));
        }
        if lower.contains("suggesttags") {
            let input = variables.get("input").cloned().unwrap_or_else(|| json!({}));
            let suggestions = query_suggest_tags(&state.pool, &input)
                .await
                .unwrap_or_default();
            torrent_map.insert(
                "suggestTags".to_string(),
                json!({ "suggestions": suggestions }),
            );
        }
        if lower.contains("files") {
            let input = variables.get("input").cloned().unwrap_or_else(|| json!({}));
            let hashes: Vec<String> = input
                .get("infoHashes")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default()
                .into_iter()
                .filter_map(|v| v.as_str().map(str::to_string))
                .collect();
            let limit = input
                .get("limit")
                .and_then(Value::as_i64)
                .unwrap_or(10)
                .clamp(1, 500);
            let page = input
                .get("page")
                .and_then(Value::as_i64)
                .unwrap_or(1)
                .max(1);
            let offset = input
                .get("offset")
                .and_then(Value::as_i64)
                .unwrap_or((page - 1) * limit)
                .max(0);
            let bytes: Vec<Vec<u8>> = hashes.iter().filter_map(|h| hex::decode(h).ok()).collect();
            let total: i64 = if bytes.is_empty() {
                0
            } else {
                sqlx::query_scalar("SELECT count(*) FROM torrent_files WHERE info_hash = ANY($1)")
                    .bind(&bytes)
                    .fetch_one(&state.pool)
                    .await
                    .unwrap_or(0)
            };
            let rows = if bytes.is_empty() {
                Vec::new()
            } else {
                sqlx::query(
                    r#"SELECT info_hash, "index", path, size, created_at, updated_at
                       FROM torrent_files WHERE info_hash = ANY($1)
                       ORDER BY info_hash, "index" LIMIT $2 OFFSET $3"#,
                )
                .bind(&bytes)
                .bind(limit)
                .bind(offset)
                .fetch_all(&state.pool)
                .await
                .unwrap_or_default()
            };
            let mut items = Vec::new();
            for row in rows {
                let info_hash: Vec<u8> = row.try_get("info_hash").unwrap_or_default();
                let index: i32 = row.try_get("index").unwrap_or(0);
                let path: String = row.try_get("path").unwrap_or_default();
                let size: i64 = row.try_get("size").unwrap_or(0);
                let created_at: DateTime<Utc> =
                    row.try_get("created_at").unwrap_or_else(|_| Utc::now());
                let updated_at: DateTime<Utc> =
                    row.try_get("updated_at").unwrap_or_else(|_| Utc::now());
                items.push(json!({
                    "infoHash": hex::encode(info_hash),
                    "index": index,
                    "path": path,
                    "size": size,
                    "fileType": null,
                    "createdAt": created_at.to_rfc3339(),
                    "updatedAt": updated_at.to_rfc3339(),
                }));
            }
            torrent_map.insert(
                "files".to_string(),
                json!({
                    "totalCount": total,
                    "hasNextPage": offset + limit < total,
                    "items": items
                }),
            );
        }
        if lower.contains("metrics") && lower.contains("torrent") && !lower.contains("queue") {
            let input = variables.get("input").cloned().unwrap_or_else(|| json!({}));
            let buckets = query_torrent_metrics(&state.pool, &input)
                .await
                .unwrap_or_default();
            torrent_map.insert("metrics".to_string(), json!({ "buckets": buckets }));
        }
        if !torrent_map.is_empty() {
            data.insert("torrent".to_string(), Value::Object(torrent_map));
        }
    }

    if lower.contains("bittorrent") {
        data.insert("bittorrent".to_string(), json!({ "clients": [] }));
    }

    if lower.contains("rssfeed") {
        data.insert("rssFeed".to_string(), json!({ "list": { "items": [] } }));
    }

    if lower.contains("prowlarr") {
        data.insert(
            "prowlarr".to_string(),
            json!({ "status": {
                "enabled": false,
                "configured": false,
                "url": "",
                "pollIntervalSeconds": 300,
                "syncing": false,
                "indexers": []
            } }),
        );
    }

    if lower.contains("queue") {
        let input = variables.get("input").cloned().unwrap_or_else(|| json!({}));
        let mut queue_map = serde_json::Map::new();
        if lower.contains("metrics") {
            let buckets = query_queue_metrics(&state.pool, &input)
                .await
                .unwrap_or_default();
            queue_map.insert("metrics".to_string(), json!({ "buckets": buckets }));
        }
        if lower.contains("jobs") || !lower.contains("metrics") {
            let jobs = query_queue_jobs(&state.pool, &input)
                .await
                .unwrap_or_else(|_| {
                    json!({
                        "totalCount": 0,
                        "hasNextPage": false,
                        "items": [],
                        "aggregations": { "queue": [], "status": [] }
                    })
                });
            queue_map.insert("jobs".to_string(), jobs);
        }
        data.insert("queue".to_string(), Value::Object(queue_map));
    }

    if lower.contains("savedsearch") {
        data.insert(
            "savedSearch".to_string(),
            json!({ "list": { "items": [] } }),
        );
    }

    if lower.contains("refreshpeers") {
        let hashes = variables
            .get("infoHashes")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();
        let mut items = Vec::new();
        for h in hashes {
            let Some(hex_str) = h.as_str() else { continue };
            let Ok(id) = hex_str.parse::<crate::protocol::id::Id>() else {
                items.push(json!({ "infoHash": hex_str, "seeders": null, "leechers": null, "peersUpdatedAt": null, "error": "invalid infoHash" }));
                continue;
            };
            let row: Option<(Option<i32>, Option<i32>)> = sqlx::query_as(
                "SELECT seeders, leechers FROM torrents_torrent_sources WHERE info_hash = $1 ORDER BY updated_at DESC LIMIT 1",
            )
            .bind(&id.0[..])
            .fetch_optional(&state.pool)
            .await
            .unwrap_or(None);
            let (seeders, leechers) = row.unwrap_or((None, None));
            items.push(json!({
                "infoHash": hex_str,
                "seeders": seeders,
                "leechers": leechers,
                "peersUpdatedAt": null,
                "error": null
            }));
        }
        let mut torrent_map = data
            .get("torrent")
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default();
        torrent_map.insert("refreshPeers".to_string(), json!({ "items": items }));
        data.insert("torrent".to_string(), Value::Object(torrent_map));
    }

    if lower.contains("settags") || lower.contains("puttags") || lower.contains("deletetags") {
        let hashes: Vec<Vec<u8>> = variables
            .get("infoHashes")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default()
            .iter()
            .filter_map(|v| v.as_str())
            .filter_map(|h| hex::decode(h).ok())
            .collect();
        let tag_names: Vec<String> = variables
            .get("tagNames")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default()
            .iter()
            .filter_map(|v| v.as_str().map(str::to_string))
            .collect();
        let is_by_search = lower.contains("bysearch");
        let mut affected = 0u64;
        if !is_by_search && !hashes.is_empty() {
            let now = Utc::now();
            if lower.contains("settags") {
                sqlx::query("DELETE FROM torrent_tags WHERE info_hash = ANY($1)")
                    .bind(&hashes)
                    .execute(&state.pool)
                    .await
                    .ok();
                for name in &tag_names {
                    for hash in &hashes {
                        let res = sqlx::query(
                            "INSERT INTO torrent_tags (info_hash, name, created_at, updated_at) VALUES ($1, $2, $3, $3) ON CONFLICT DO NOTHING",
                        )
                        .bind(hash)
                        .bind(name)
                        .bind(now)
                        .execute(&state.pool)
                        .await;
                        if let Ok(res) = res {
                            affected += res.rows_affected();
                        }
                    }
                }
            } else if lower.contains("puttags") {
                for name in &tag_names {
                    for hash in &hashes {
                        let res = sqlx::query(
                            "INSERT INTO torrent_tags (info_hash, name, created_at, updated_at) VALUES ($1, $2, $3, $3) ON CONFLICT DO NOTHING",
                        )
                        .bind(hash)
                        .bind(name)
                        .bind(now)
                        .execute(&state.pool)
                        .await;
                        if let Ok(res) = res {
                            affected += res.rows_affected();
                        }
                    }
                }
            } else if lower.contains("deletetags") {
                if tag_names.is_empty() {
                    if let Ok(res) =
                        sqlx::query("DELETE FROM torrent_tags WHERE info_hash = ANY($1)")
                            .bind(&hashes)
                            .execute(&state.pool)
                            .await
                    {
                        affected = res.rows_affected();
                    }
                } else {
                    for name in &tag_names {
                        if let Ok(res) = sqlx::query(
                            "DELETE FROM torrent_tags WHERE info_hash = ANY($1) AND name = $2",
                        )
                        .bind(&hashes)
                        .bind(name)
                        .execute(&state.pool)
                        .await
                        {
                            affected += res.rows_affected();
                        }
                    }
                }
            }
        }
        let mut torrent_map = data
            .get("torrent")
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default();
        if is_by_search {
            let key = if lower.contains("settags") {
                "setTagsBySearch"
            } else if lower.contains("puttags") {
                "putTagsBySearch"
            } else {
                "deleteTagsBySearch"
            };
            torrent_map.insert(key.to_string(), json!({ "affectedCount": affected }));
        } else if lower.contains("settags") {
            torrent_map.insert("setTags".to_string(), Value::Null);
        } else if lower.contains("puttags") {
            torrent_map.insert("putTags".to_string(), Value::Null);
        } else {
            torrent_map.insert("deleteTags".to_string(), Value::Null);
        }
        data.insert("torrent".to_string(), Value::Object(torrent_map));
    }

    if lower.contains("delete") && lower.contains("torrent") && lower.contains("mutation") {
        let hashes = variables
            .get("infoHashes")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();
        let mut affected = 0u64;
        for h in hashes {
            if let Some(hex) = h.as_str() {
                if let Ok(id) = hex.parse::<crate::protocol::id::Id>() {
                    if let Ok(res) = sqlx::query("DELETE FROM torrents WHERE info_hash = $1")
                        .bind(&id.0[..])
                        .execute(&state.pool)
                        .await
                    {
                        affected += res.rows_affected();
                    }
                }
            }
        }
        let mut torrent_map = data
            .get("torrent")
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default();
        torrent_map.insert("delete".to_string(), Value::Null);
        torrent_map.insert(
            "deleteBySearch".to_string(),
            json!({ "affectedCount": affected }),
        );
        data.insert("torrent".to_string(), Value::Object(torrent_map));
    }

    Json(json!({ "data": Value::Object(data) })).into_response()
}

async fn query_suggest_tags(pool: &PgPool, input: &Value) -> Result<Vec<Value>, sqlx::Error> {
    let prefix = input
        .get("prefix")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let exclusions: Vec<String> = input
        .get("exclusions")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
        .iter()
        .filter_map(|v| v.as_str().map(str::to_string))
        .collect();
    let rows = sqlx::query(
        r#"SELECT name, count(*)::bigint AS count
           FROM torrent_tags
           WHERE ($1::text = '' OR name ILIKE $1 || '%')
             AND NOT (name = ANY($2::text[]))
           GROUP BY name
           ORDER BY count DESC, name
           LIMIT 20"#,
    )
    .bind(prefix)
    .bind(exclusions)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .iter()
        .filter_map(|row| {
            let name: String = row.try_get("name").ok()?;
            let count: i64 = row.try_get("count").ok()?;
            Some(json!({ "name": name, "count": count }))
        })
        .collect())
}

async fn query_queue_jobs(pool: &PgPool, input: &Value) -> Result<Value, sqlx::Error> {
    let queues = metric_string_list(input, "queues");
    let statuses = metric_string_list(input, "statuses");
    let limit = input
        .get("limit")
        .and_then(Value::as_i64)
        .unwrap_or(20)
        .clamp(1, 500);
    let page = input
        .get("page")
        .and_then(Value::as_i64)
        .unwrap_or(1)
        .max(1);
    let offset = input
        .get("offset")
        .and_then(Value::as_i64)
        .unwrap_or((page - 1) * limit)
        .max(0);
    let order_field = input
        .get("orderBy")
        .and_then(Value::as_array)
        .and_then(|a| a.first())
        .and_then(|o| o.get("field"))
        .and_then(Value::as_str)
        .unwrap_or("created_at");
    let descending = input
        .get("orderBy")
        .and_then(Value::as_array)
        .and_then(|a| a.first())
        .and_then(|o| o.get("descending"))
        .and_then(Value::as_bool)
        .unwrap_or(true);
    let order_col = match order_field {
        "ran_at" => "ran_at",
        "priority" => "priority",
        _ => "created_at",
    };
    let order_dir = if descending { "DESC" } else { "ASC" };
    let total: i64 = sqlx::query_scalar(
        r#"SELECT count(*) FROM queue_jobs
           WHERE ($1::text[] IS NULL OR queue = ANY($1))
             AND ($2::text[] IS NULL OR status::text = ANY($2))"#,
    )
    .bind(&queues)
    .bind(&statuses)
    .fetch_one(pool)
    .await
    .unwrap_or(0);
    let sql = format!(
        r#"SELECT id::text AS id, queue, status::text AS status, payload::text AS payload,
                  priority, retries, max_retries, run_after, ran_at, error, created_at
           FROM queue_jobs
           WHERE ($1::text[] IS NULL OR queue = ANY($1))
             AND ($2::text[] IS NULL OR status::text = ANY($2))
           ORDER BY {order_col} {order_dir} NULLS LAST, id
           LIMIT $3 OFFSET $4"#
    );
    let rows = sqlx::query(&sql)
        .bind(&queues)
        .bind(&statuses)
        .bind(limit)
        .bind(offset)
        .fetch_all(pool)
        .await
        .unwrap_or_default();
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        let id: String = row.try_get("id").unwrap_or_default();
        let queue: String = row.try_get("queue").unwrap_or_default();
        let status: String = row.try_get("status").unwrap_or_default();
        let payload: String = row.try_get("payload").unwrap_or_default();
        let priority: i32 = row.try_get("priority").unwrap_or(0);
        let retries: i32 = row.try_get("retries").unwrap_or(0);
        let max_retries: i32 = row.try_get("max_retries").unwrap_or(0);
        let run_after: DateTime<Utc> = row.try_get("run_after").unwrap_or_else(|_| Utc::now());
        let ran_at: Option<DateTime<Utc>> = row.try_get("ran_at").ok().flatten();
        let error: Option<String> = row.try_get("error").ok().flatten();
        let created_at: DateTime<Utc> = row.try_get("created_at").unwrap_or_else(|_| Utc::now());
        items.push(json!({
            "id": id,
            "queue": queue,
            "status": status,
            "payload": payload,
            "priority": priority,
            "retries": retries,
            "maxRetries": max_retries,
            "runAfter": run_after.to_rfc3339(),
            "ranAt": ran_at.map(|t| t.to_rfc3339()),
            "error": error,
            "createdAt": created_at.to_rfc3339()
        }));
    }
    let queue_aggs = sqlx::query(
        r#"SELECT queue AS value, count(*)::bigint AS count FROM queue_jobs
           WHERE ($1::text[] IS NULL OR status::text = ANY($1))
           GROUP BY queue ORDER BY count DESC, queue"#,
    )
    .bind(&statuses)
    .fetch_all(pool)
    .await
    .unwrap_or_default();
    let queue_aggs: Vec<Value> = queue_aggs
        .iter()
        .filter_map(|row| {
            let value: String = row.try_get("value").ok()?;
            let count: i64 = row.try_get("count").ok()?;
            Some(json!({ "value": value.clone(), "label": value, "count": count }))
        })
        .collect();
    let status_aggs = sqlx::query(
        r#"SELECT status::text AS value, count(*)::bigint AS count FROM queue_jobs
           WHERE ($1::text[] IS NULL OR queue = ANY($1))
           GROUP BY status ORDER BY count DESC, value"#,
    )
    .bind(&queues)
    .fetch_all(pool)
    .await
    .unwrap_or_default();
    let status_aggs: Vec<Value> = status_aggs
        .iter()
        .filter_map(|row| {
            let value: String = row.try_get("value").ok()?;
            let count: i64 = row.try_get("count").ok()?;
            Some(json!({ "value": value.clone(), "label": value, "count": count }))
        })
        .collect();
    Ok(json!({
        "totalCount": total,
        "hasNextPage": offset + limit < total,
        "items": items,
        "aggregations": { "queue": queue_aggs, "status": status_aggs }
    }))
}

fn metric_datetime(input: &Value, key: &str) -> Option<DateTime<Utc>> {
    input
        .get(key)
        .and_then(Value::as_str)
        .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
        .map(|d| d.with_timezone(&Utc))
}

fn metric_bucket_duration(input: &Value) -> &'static str {
    match input.get("bucketDuration").and_then(Value::as_str) {
        Some("minute") => "minute",
        Some("day") => "day",
        _ => "hour",
    }
}

fn metric_string_list(input: &Value, key: &str) -> Option<Vec<String>> {
    let values: Vec<String> = input
        .get(key)
        .and_then(Value::as_array)?
        .iter()
        .filter_map(|v| v.as_str().map(str::to_string))
        .collect();
    if values.is_empty() {
        None
    } else {
        Some(values)
    }
}

async fn query_torrent_metrics(pool: &PgPool, input: &Value) -> Result<Vec<Value>, sqlx::Error> {
    let duration = metric_bucket_duration(input);
    let start = metric_datetime(input, "startTime");
    let end = metric_datetime(input, "endTime");
    let sources = metric_string_list(input, "sources");
    let rows = sqlx::query(
        r#"SELECT source,
                  date_trunc($1, updated_at) AS bucket,
                  (updated_at > created_at + interval '1 hour') AS updated,
                  count(*)::bigint AS count
           FROM torrents_torrent_sources
           WHERE ($2::timestamptz IS NULL OR updated_at >= $2)
             AND ($3::timestamptz IS NULL OR updated_at <= $3)
             AND ($4::text[] IS NULL OR source = ANY($4))
           GROUP BY source, bucket, updated
           ORDER BY source, bucket, updated"#,
    )
    .bind(duration)
    .bind(start)
    .bind(end)
    .bind(sources)
    .fetch_all(pool)
    .await?;
    let mut buckets = Vec::with_capacity(rows.len());
    for row in rows {
        let source: String = row.try_get("source")?;
        let bucket: DateTime<Utc> = row.try_get("bucket")?;
        let updated: bool = row.try_get("updated")?;
        let count: i64 = row.try_get("count")?;
        buckets.push(json!({
            "source": source,
            "bucket": bucket.to_rfc3339(),
            "updated": updated,
            "count": count
        }));
    }
    Ok(buckets)
}

async fn query_queue_metrics(pool: &PgPool, input: &Value) -> Result<Vec<Value>, sqlx::Error> {
    let duration = metric_bucket_duration(input);
    let start = metric_datetime(input, "startTime");
    let end = metric_datetime(input, "endTime");
    let queues = metric_string_list(input, "queues");
    let statuses = metric_string_list(input, "statuses");
    let rows = sqlx::query(
        r#"SELECT queue,
                  status::text AS status,
                  date_trunc($1, created_at) AS created_at_bucket,
                  CASE WHEN ran_at IS NULL THEN NULL ELSE date_trunc($1, ran_at) END AS ran_at_bucket,
                  count(*)::bigint AS count,
                  SUM(EXTRACT(EPOCH FROM (ran_at - run_after)))::double precision AS latency_seconds
           FROM queue_jobs
           WHERE ($2::timestamptz IS NULL OR status::text <> 'pending' OR created_at >= $2)
             AND ($2::timestamptz IS NULL OR status::text = 'pending' OR ran_at >= $2)
             AND ($3::timestamptz IS NULL OR status::text <> 'pending' OR created_at <= $3)
             AND ($3::timestamptz IS NULL OR status::text = 'pending' OR ran_at <= $3)
             AND ($4::text[] IS NULL OR queue = ANY($4))
             AND ($5::text[] IS NULL OR status::text = ANY($5))
           GROUP BY queue, status, created_at_bucket, ran_at_bucket
           ORDER BY queue, status, created_at_bucket, ran_at_bucket"#,
    )
    .bind(duration)
    .bind(start)
    .bind(end)
    .bind(queues)
    .bind(statuses)
    .fetch_all(pool)
    .await?;
    let mut buckets = Vec::with_capacity(rows.len());
    for row in rows {
        let queue: String = row.try_get("queue")?;
        let status: String = row.try_get("status")?;
        let created_bucket: DateTime<Utc> = row.try_get("created_at_bucket")?;
        let ran_bucket: Option<DateTime<Utc>> = row.try_get("ran_at_bucket")?;
        let count: i64 = row.try_get("count")?;
        let latency_seconds: Option<f64> = row.try_get("latency_seconds")?;
        let latency = latency_seconds
            .filter(|v| *v > 0.0)
            .map(|v| format!("{v:.3}s"));
        buckets.push(json!({
            "queue": queue,
            "status": status,
            "createdAtBucket": created_bucket.to_rfc3339(),
            "ranAtBucket": ran_bucket.map(|b| b.to_rfc3339()),
            "count": count,
            "latency": latency
        }));
    }
    Ok(buckets)
}

async fn graphql_search(pool: &PgPool, input: &Value) -> Result<Value, sqlx::Error> {
    let query_string = input
        .get("queryString")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let limit = input
        .get("limit")
        .and_then(Value::as_i64)
        .unwrap_or(100)
        .clamp(1, 500);
    let offset = input
        .get("offset")
        .and_then(Value::as_i64)
        .or_else(|| {
            let page = input.get("page").and_then(Value::as_i64).unwrap_or(0);
            (page > 0).then_some(page * limit)
        })
        .unwrap_or(0)
        .max(0);
    let mut where_sql = String::from("TRUE");
    let mut bind_query: Option<String> = None;
    let mut bind_hashes: Option<Vec<Vec<u8>>> = None;
    if !query_string.trim().is_empty() {
        where_sql.push_str(
            " AND (t.name ILIKE '%' || $1 || '%' OR tc.tsv @@ plainto_tsquery('simple', $1))",
        );
        bind_query = Some(query_string.clone());
    }
    if let Some(arr) = input.get("infoHashes").and_then(Value::as_array) {
        let hashes: Vec<Vec<u8>> = arr
            .iter()
            .filter_map(|v| v.as_str())
            .filter_map(|h| hex::decode(h).ok())
            .collect();
        if !hashes.is_empty() {
            let idx = if bind_query.is_some() { 2 } else { 1 };
            where_sql.push_str(&format!(" AND tc.info_hash = ANY(${idx})"));
            bind_hashes = Some(hashes);
        }
    }
    let count_sql = format!(
        "SELECT count(*) FROM torrent_contents tc JOIN torrents t ON t.info_hash = tc.info_hash WHERE {where_sql}"
    );
    let mut count_q = sqlx::query_scalar::<_, i64>(&count_sql);
    if let Some(q) = &bind_query {
        count_q = count_q.bind(q);
    }
    if let Some(hashes) = &bind_hashes {
        count_q = count_q.bind(hashes);
    }
    let total_count = count_q.fetch_one(pool).await.unwrap_or(0);
    let bind_count = bind_query.is_some() as usize + bind_hashes.is_some() as usize;
    let sql = format!(
        "SELECT t.info_hash, t.name, t.size, t.files_status::text AS files_status, t.files_count, t.created_at, t.updated_at,
                tc.content_type, tc.video_resolution, tc.video_source, tc.video_codec,
                tc.video_3d, tc.video_modifier, tc.release_group, tc.seeders, tc.leechers,
                tc.published_at, tc.episodes
         FROM torrent_contents tc JOIN torrents t ON t.info_hash = tc.info_hash
         WHERE {where_sql}
         ORDER BY tc.published_at DESC, t.info_hash DESC
         LIMIT ${np} OFFSET ${nn}",
        np = bind_count + 1,
        nn = bind_count + 2
    );
    let mut rows_q = sqlx::query(&sql);
    if let Some(q) = &bind_query {
        rows_q = rows_q.bind(q);
    }
    if let Some(hashes) = &bind_hashes {
        rows_q = rows_q.bind(hashes);
    }
    rows_q = rows_q.bind(limit).bind(offset);
    let rows = rows_q.fetch_all(pool).await?;
    let hash_bytes: Vec<Vec<u8>> = rows
        .iter()
        .filter_map(|row| row.try_get::<Vec<u8>, _>("info_hash").ok())
        .collect();
    let mut tags_by_hash: HashMap<Vec<u8>, Vec<String>> = HashMap::new();
    let mut sources_by_hash: HashMap<
        Vec<u8>,
        Vec<(String, String, Option<i32>, Option<i32>, Option<String>)>,
    > = HashMap::new();
    if !hash_bytes.is_empty() {
        if let Ok(tag_rows) = sqlx::query(
            "SELECT info_hash, name FROM torrent_tags WHERE info_hash = ANY($1) ORDER BY name",
        )
        .bind(&hash_bytes)
        .fetch_all(pool)
        .await
        {
            for row in tag_rows {
                if let (Ok(hash), Ok(name)) = (
                    row.try_get::<Vec<u8>, _>("info_hash"),
                    row.try_get::<String, _>("name"),
                ) {
                    tags_by_hash.entry(hash).or_default().push(name);
                }
            }
        }
        if let Ok(source_rows) = sqlx::query(
            r#"SELECT tts.info_hash, tts.source, COALESCE(ts.name, tts.source) AS name,
                      tts.seeders, tts.leechers, tts.import_id
               FROM torrents_torrent_sources tts
               LEFT JOIN torrent_sources ts ON ts.key = tts.source
               WHERE tts.info_hash = ANY($1)
               ORDER BY tts.source"#,
        )
        .bind(&hash_bytes)
        .fetch_all(pool)
        .await
        {
            for row in source_rows {
                if let Ok(hash) = row.try_get::<Vec<u8>, _>("info_hash") {
                    let source: String = row.try_get("source").unwrap_or_default();
                    let name: String = row.try_get("name").unwrap_or_else(|_| source.clone());
                    let seeders: Option<i32> = row.try_get("seeders").ok().flatten();
                    let leechers: Option<i32> = row.try_get("leechers").ok().flatten();
                    let import_id: Option<String> = row.try_get("import_id").ok().flatten();
                    sources_by_hash
                        .entry(hash)
                        .or_default()
                        .push((source, name, seeders, leechers, import_id));
                }
            }
        }
    }
    let mut items = Vec::new();
    for row in rows {
        let raw_hash: Vec<u8> = row.try_get("info_hash")?;
        let info_hash = hex::encode(&raw_hash);
        let name: String = row.try_get("name")?;
        let size: i64 = row.try_get("size")?;
        let files_status: String = row.try_get("files_status")?;
        let files_count: Option<i32> = row.try_get("files_count").ok().flatten();
        let created_at: DateTime<Utc> = row.try_get("created_at")?;
        let updated_at: DateTime<Utc> = row.try_get("updated_at")?;
        let content_type: Option<String> = row.try_get("content_type").ok().flatten();
        let resolution: Option<String> = row.try_get("video_resolution").ok().flatten();
        let source: Option<String> = row.try_get("video_source").ok().flatten();
        let codec: Option<String> = row.try_get("video_codec").ok().flatten();
        let video_3d: Option<String> = row.try_get("video_3d").ok().flatten();
        let modifier: Option<String> = row.try_get("video_modifier").ok().flatten();
        let release_group: Option<String> = row.try_get("release_group").ok().flatten();
        let mut seeders: Option<i32> = row.try_get("seeders").ok().flatten();
        let mut leechers: Option<i32> = row.try_get("leechers").ok().flatten();
        let source_entries = sources_by_hash.get(&raw_hash).cloned().unwrap_or_default();
        if source_entries.is_empty() {
            let fallback_seeders = seeders;
            let fallback_leechers = leechers;
            let _ = (fallback_seeders, fallback_leechers);
        }
        for (_, _, s, l, _) in &source_entries {
            if let Some(s) = s {
                seeders = Some(seeders.map(|v| v.max(*s)).unwrap_or(*s));
            }
            if let Some(l) = l {
                leechers = Some(leechers.map(|v| v.max(*l)).unwrap_or(*l));
            }
        }
        let tag_names = tags_by_hash.get(&raw_hash).cloned().unwrap_or_default();
        let sources_json: Vec<Value> = source_entries
            .iter()
            .map(|(key, name, seeders, leechers, import_id)| {
                json!({
                    "key": key,
                    "name": name,
                    "importId": import_id,
                    "seeders": seeders,
                    "leechers": leechers
                })
            })
            .collect();
        let published_at: DateTime<Utc> = row.try_get("published_at")?;
        let magnet = format!(
            "magnet:?xt=urn:btih:{}&dn={}",
            info_hash,
            urlencoding(&name)
        );
        items.push(json!({
            "id": format!("{}:{}:?:?", info_hash, content_type.clone().unwrap_or_else(|| "?".to_string())),
            "infoHash": info_hash,
            "contentType": content_type,
            "contentSource": null,
            "contentId": null,
            "content": null,
            "title": name,
            "languages": null,
            "episodes": null,
            "videoResolution": resolution,
            "videoSource": source,
            "videoCodec": codec,
            "video3d": video_3d,
            "videoModifier": modifier,
            "releaseGroup": release_group,
            "seeders": seeders,
            "leechers": leechers,
            "peersUpdatedAt": null,
            "publishedAt": published_at.to_rfc3339(),
            "createdAt": created_at.to_rfc3339(),
            "updatedAt": updated_at.to_rfc3339(),
            "matchedFiles": [],
            "matchedFilesCount": 0,
            "torrent": {
                "infoHash": info_hash,
                "name": name,
                "size": size,
                "hasFilesInfo": files_status != "no_info",
                "singleFile": files_status == "single",
                "extension": null,
                "filesStatus": files_status,
                "filesCount": files_count,
                "fileType": null,
                "fileTypes": null,
                "files": null,
                "sources": sources_json,
                "seeders": seeders,
                "leechers": leechers,
                "tagNames": tag_names,
                "magnetUri": magnet,
                "createdAt": created_at.to_rfc3339(),
                "updatedAt": updated_at.to_rfc3339(),
            }
        }));
    }
    let content_type_aggs: Vec<Value> = sqlx::query(
        "SELECT content_type, count(*)::bigint AS count FROM torrent_contents GROUP BY content_type ORDER BY count DESC",
    )
    .fetch_all(pool)
    .await
    .unwrap_or_default()
    .into_iter()
    .filter_map(|row| {
        let value: Option<String> = row.try_get("content_type").ok().flatten();
        let count: i64 = row.try_get("count").ok()?;
        let label = value.clone().unwrap_or_else(|| "unknown".to_string());
        Some(json!({ "value": value, "label": label, "count": count, "isEstimate": false }))
    })
    .collect();
    let source_aggs: Vec<Value> = sqlx::query(
        r#"SELECT tts.source AS value, COALESCE(ts.name, tts.source) AS label, count(*)::bigint AS count
           FROM torrents_torrent_sources tts
           LEFT JOIN torrent_sources ts ON ts.key = tts.source
           GROUP BY tts.source, ts.name ORDER BY count DESC, value"#,
    )
    .fetch_all(pool)
    .await
    .unwrap_or_default()
    .into_iter()
    .filter_map(|row| {
        let value: String = row.try_get("value").ok()?;
        let label: String = row.try_get("label").unwrap_or_else(|_| value.clone());
        let count: i64 = row.try_get("count").ok()?;
        Some(json!({ "value": value, "label": label, "count": count, "isEstimate": false }))
    })
    .collect();
    let tag_aggs: Vec<Value> = sqlx::query(
        "SELECT name, count(*)::bigint AS count FROM torrent_tags GROUP BY name ORDER BY count DESC, name",
    )
    .fetch_all(pool)
    .await
    .unwrap_or_default()
    .into_iter()
    .filter_map(|row| {
        let value: String = row.try_get("name").ok()?;
        let count: i64 = row.try_get("count").ok()?;
        Some(json!({ "value": value.clone(), "label": value, "count": count, "isEstimate": false }))
    })
    .collect();
    Ok(json!({
        "totalCount": total_count,
        "totalCountIsEstimate": false,
        "hasNextPage": offset + limit < total_count,
        "items": items,
        "aggregations": {
            "contentType": content_type_aggs, "torrentSource": source_aggs,
            "torrentTag": tag_aggs, "torrentFileType": [],
            "language": [], "genre": [], "releaseYear": [], "videoResolution": [], "videoSource": []
        }
    }))
}

async fn torznab_api(State(state): State<AppState>, RawQuery(query): RawQuery) -> Response {
    torznab_handle(state, None, query).await
}

async fn torznab_api_profile(
    State(state): State<AppState>,
    Path(profile): Path<String>,
    RawQuery(query): RawQuery,
) -> Response {
    torznab_handle(state, Some(profile), query).await
}

async fn torznab_handle(
    state: AppState,
    profile: Option<String>,
    query: Option<String>,
) -> Response {
    let mut params: Vec<(String, String)> = query
        .as_deref()
        .map(|q| {
            url::form_urlencoded::parse(q.as_bytes())
                .into_owned()
                .collect()
        })
        .unwrap_or_default();
    for (k, v) in params.clone() {
        if v.is_empty() {
            params.retain(|(key, _)| key != &k);
        }
    }
    let get = |name: &str| -> Option<String> {
        params
            .iter()
            .find(|(k, _)| k.eq_ignore_ascii_case(name))
            .map(|(_, v)| v.clone())
    };
    if let Some(p) = profile {
        if !p.is_empty() && p != "api" && p != "default" {
            return torznab_xml_error(
                StatusCode::NOT_FOUND,
                100,
                &format!("profile not found: {p}"),
            );
        }
    }
    let t = get("t").unwrap_or_default();
    if t.is_empty() {
        return torznab_xml_error(StatusCode::OK, 200, "missing parameter (t)");
    }
    if t == "caps" {
        return xml_response(torznab_caps_xml());
    }
    if !["search", "movie", "tvsearch", "music", "book"].contains(&t.as_str()) {
        return torznab_xml_error(StatusCode::OK, 202, &format!("unsupported function: {t}"));
    }
    let q = get("q").unwrap_or_default();
    let limit = get("limit")
        .and_then(|v| v.parse::<i64>().ok())
        .filter(|v| *v > 0)
        .map(|v| v.min(100))
        .unwrap_or(100);
    let offset = get("offset")
        .and_then(|v| v.parse::<i64>().ok())
        .filter(|v| *v >= 0)
        .map(|v| v.min(10_000))
        .unwrap_or(0);
    let cats: Vec<i64> = params
        .iter()
        .filter(|(k, _)| k.eq_ignore_ascii_case("cat"))
        .flat_map(|(_, v)| v.split(',').filter_map(|c| c.parse::<i64>().ok()))
        .collect();
    let content_types = categories_to_content_types(&cats);

    let mut where_sql = String::from("TRUE");
    let mut binds: Vec<String> = Vec::new();
    if !q.trim().is_empty() {
        binds.push(q.clone());
        where_sql.push_str(&format!(
            " AND (t.name ILIKE '%' || ${} || '%' OR tc.tsv @@ plainto_tsquery('simple', ${}))",
            binds.len(),
            binds.len()
        ));
    }
    if !content_types.is_empty() {
        let idx = binds.len() + 1;
        // Use fixed content type OR list with simple escaping (known enum values).
        let mut ors = Vec::new();
        for ct in &content_types {
            if !ct.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
                continue;
            }
            ors.push(format!("tc.content_type = '{ct}'"));
        }
        if !ors.is_empty() {
            where_sql.push_str(&format!(" AND ({})", ors.join(" OR ")));
        }
        let _ = idx;
    }
    let count_sql = format!(
        "SELECT count(*) FROM torrent_contents tc JOIN torrents t ON t.info_hash = tc.info_hash WHERE {where_sql}"
    );
    let mut cq = sqlx::query_scalar::<_, i64>(&count_sql);
    for b in &binds {
        cq = cq.bind(b);
    }
    let total = cq.fetch_one(&state.pool).await.unwrap_or(0);
    let sql = format!(
        "SELECT t.info_hash, t.name, t.size, tc.seeders, tc.leechers, tc.content_type, tc.published_at
         FROM torrent_contents tc JOIN torrents t ON t.info_hash = tc.info_hash
         WHERE {where_sql}
         ORDER BY tc.published_at DESC, t.info_hash DESC
         LIMIT ${} OFFSET ${}",
        binds.len() + 1,
        binds.len() + 2
    );
    let mut rows_q = sqlx::query(&sql);
    for b in &binds {
        rows_q = rows_q.bind(b);
    }
    rows_q = rows_q.bind(limit).bind(offset);
    let rows = rows_q.fetch_all(&state.pool).await.unwrap_or_default();
    let mut items_xml = String::new();
    for row in rows {
        let info_hash: Vec<u8> = row.try_get("info_hash").unwrap_or_default();
        let info_hash = hex::encode(info_hash);
        let name: String = row.try_get("name").unwrap_or_default();
        let size: i64 = row.try_get("size").unwrap_or(0);
        let seeders: Option<i32> = row.try_get("seeders").ok().flatten();
        let leechers: Option<i32> = row.try_get("leechers").ok().flatten();
        let content_type: Option<String> = row.try_get("content_type").ok().flatten();
        let published_at: DateTime<Utc> =
            row.try_get("published_at").unwrap_or_else(|_| Utc::now());
        let category = content_type_to_category(content_type.as_deref());
        let magnet = format!(
            "magnet:?xt=urn:btih:{}&dn={}",
            info_hash,
            urlencoding(&name)
        );
        items_xml.push_str(&format!(
            "<item><title>{}</title><guid isPermaLink=\"true\">{}</guid><pubDate>{}</pubDate><category>{}</category><link>{}?t=get&amp;id={}</link><size>{}</size><description>{}</description><comments>{}</comments><enclosure url=\"{}\" length=\"{}\" type=\"application/x-bittorrent;x-scheme-handler/magnet\" /><torznab:attr name=\"category\" value=\"{}\" />{}{}<torznab:attr name=\"infohash\" value=\"{}\" /></item>",
            xml_escape(&name),
            xml_escape(&info_hash),
            published_at.format("%a, %d %b %Y %H:%M:%S +0000"),
            category,
            xml_escape(&format!("{}/torznab/api", "")),
            info_hash,
            size,
            xml_escape(&name),
            xml_escape(&format!("/torznab/api?t=search&q={}", urlencoding(&name))),
            xml_escape(&magnet),
            size,
            category,
            seeders.map(|s| format!("<torznab:attr name=\"seeders\" value=\"{s}\" />")).unwrap_or_default(),
            leechers.map(|l| format!("<torznab:attr name=\"leechers\" value=\"{l}\" />")).unwrap_or_default(),
            xml_escape(&info_hash),
        ));
    }
    let xml = format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?><rss version=\"2.0\" xmlns:atom=\"http://www.w3.org/2005/Atom\" xmlns:torznab=\"http://torznab.com/schemas/2015/feed\"><channel><title>bitmagnet</title><link>/torznab/api</link><description>bitmagnet-ng</description><generator>bitmagnet-ng</generator><torznab:response offset=\"{offset}\" total=\"{total}\" />{items_xml}</channel></rss>"
    );
    xml_response(xml)
}

fn xml_response(xml: String) -> Response {
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "application/xml; charset=utf-8")],
        xml,
    )
        .into_response()
}

fn torznab_xml_error(status: StatusCode, code: i64, description: &str) -> Response {
    let xml = format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?><error code=\"{code}\" description=\"{}\" />",
        xml_escape(description)
    );
    (
        status,
        [(header::CONTENT_TYPE, "application/xml; charset=utf-8")],
        xml,
    )
        .into_response()
}

fn torznab_caps_xml() -> String {
    let cats = [
        (
            2000,
            "Movies",
            vec![
                (2030, "Movies/SD"),
                (2040, "Movies/HD"),
                (2045, "Movies/UHD"),
                (2060, "Movies/3D"),
            ],
        ),
        (
            3000,
            "Audio",
            vec![
                (3030, "Audio/Audiobook"),
                (3010, "Audio/MP3"),
                (3040, "Audio/Lossless"),
            ],
        ),
        (4000, "PC", vec![(4050, "PC/Games"), (4010, "PC/0day")]),
        (
            5000,
            "TV",
            vec![(5030, "TV/SD"), (5040, "TV/HD"), (5045, "TV/UHD")],
        ),
        (
            6000,
            "XXX",
            vec![(6030, "XXX/DVD"), (6040, "XXX/HD"), (6045, "XXX/UHD")],
        ),
        (
            7000,
            "Books",
            vec![
                (7020, "Books/EBook"),
                (7030, "Books/Comics"),
                (7010, "Books/Mags"),
            ],
        ),
        (8000, "Other", vec![]),
    ];
    let mut cats_xml = String::new();
    for (id, name, subs) in cats {
        cats_xml.push_str(&format!("<category id=\"{id}\" name=\"{name}\">"));
        for (sid, sname) in subs {
            cats_xml.push_str(&format!("<subcat id=\"{sid}\" name=\"{sname}\" />"));
        }
        cats_xml.push_str("</category>");
    }
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?><caps><server title=\"bitmagnet\" /><limits max=\"100\" default=\"100\" /><searching><search available=\"yes\" supportedParams=\"q,imdbid,tmdbid,tvdbid\" /><tv-search available=\"yes\" supportedParams=\"q,imdbid,tmdbid,tvdbid,season,ep\" /><movie-search available=\"yes\" supportedParams=\"q,imdbid,tmdbid\" /><music-search available=\"yes\" supportedParams=\"q\" /><audio-search available=\"no\" /><book-search available=\"yes\" supportedParams=\"q\" /></searching><categories>{cats_xml}</categories><tags /></caps>"
    )
}

fn categories_to_content_types(cats: &[i64]) -> Vec<String> {
    let mut out = Vec::new();
    for cat in cats {
        let v = match *cat {
            2000 | 2030 | 2040 | 2045 | 2060 => "movie",
            5000 | 5030 | 5040 | 5045 => "tv_show",
            3000 | 3010 | 3040 => "music",
            3030 => "audiobook",
            4000 | 4010 | 4050 => "software",
            6000 | 6030 | 6040 | 6045 => "xxx",
            7000 | 7010 | 7020 => "ebook",
            7030 => "comic",
            _ => continue,
        };
        out.push(v.to_string());
    }
    out.sort();
    out.dedup();
    out
}

fn content_type_to_category(content_type: Option<&str>) -> i64 {
    match content_type {
        Some("movie") => 2040,
        Some("tv_show") => 5040,
        Some("music") => 3010,
        Some("audiobook") => 3030,
        Some("ebook") => 7020,
        Some("comic") => 7030,
        Some("software") | Some("game") => 4050,
        Some("xxx") => 6040,
        _ => 8000,
    }
}

fn xml_escape(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn urlencoding(input: &str) -> String {
    url::form_urlencoded::byte_serialize(input.as_bytes()).collect()
}

async fn import(State(state): State<AppState>, body: Bytes) -> Response {
    let text = String::from_utf8_lossy(&body);
    let mut imported = 0usize;
    for line in text.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let Ok(value) = serde_json::from_str::<Value>(line) else {
            return (StatusCode::BAD_REQUEST, "invalid JSON item\n").into_response();
        };
        let get = |names: &[&str]| -> Option<String> {
            for name in names {
                if let Some(v) = value.get(*name) {
                    if let Some(s) = v.as_str() {
                        return Some(s.to_string());
                    }
                }
            }
            None
        };
        let Some(info_hash_str) = get(&["infoHash", "InfoHash"]) else {
            return (StatusCode::BAD_REQUEST, "missing infoHash\n").into_response();
        };
        let Ok(info_hash) = info_hash_str.parse::<crate::protocol::id::Id>() else {
            return (StatusCode::BAD_REQUEST, "invalid infoHash\n").into_response();
        };
        let name = get(&["name", "Name"])
            .or_else(|| get(&["title", "Title"]))
            .unwrap_or_else(|| info_hash.to_hex());
        let size = value
            .get("size")
            .or_else(|| value.get("Size"))
            .and_then(Value::as_u64)
            .unwrap_or(0) as i64;
        let source = get(&["source", "Source"]).unwrap_or_else(|| "import".to_string());
        let content_type = get(&["contentType", "ContentType"]);
        let existing: Option<Vec<u8>> =
            sqlx::query_scalar("SELECT info_hash FROM torrents WHERE info_hash = $1")
                .bind(&info_hash.0[..])
                .fetch_optional(&state.pool)
                .await
                .unwrap_or(None);
        if existing.is_none() && size == 0 && get(&["name", "Name"]).is_none() {
            // bare infohash without metadata cannot be stored as a named torrent yet
            continue;
        }
        let res = sqlx::query(
            "INSERT INTO torrents (info_hash, name, size, private, files_status, created_at, updated_at)
             VALUES ($1, $2, $3, false, 'no_info', now(), now())
             ON CONFLICT (info_hash) DO NOTHING",
        )
        .bind(&info_hash.0[..])
        .bind(&name)
        .bind(size)
        .execute(&state.pool)
        .await;
        if res.is_err() {
            return (StatusCode::INTERNAL_SERVER_ERROR, "database error\n").into_response();
        }
        let _ = sqlx::query(
            "INSERT INTO torrent_sources (key, name, created_at, updated_at) VALUES ($1, $1, now(), now()) ON CONFLICT DO NOTHING",
        )
        .bind(&source)
        .execute(&state.pool)
        .await;
        let _ = sqlx::query(
            "INSERT INTO torrents_torrent_sources (source, info_hash, created_at, updated_at)
             VALUES ($1, $2, now(), now()) ON CONFLICT DO NOTHING",
        )
        .bind(&source)
        .bind(&info_hash.0[..])
        .execute(&state.pool)
        .await;
        let _ = sqlx::query(
            "INSERT INTO torrent_contents (info_hash, content_type, created_at, updated_at, tsv, published_at, size)
             VALUES ($1, $2, now(), now(), to_tsvector('simple', $3), now(), $4)",
        )
        .bind(&info_hash.0[..])
        .bind(&content_type)
        .bind(&name)
        .bind(size)
        .execute(&state.pool)
        .await;
        imported += 1;
    }
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "text/plain; charset=utf-8")],
        format!("{imported} items imported\nimport complete\n"),
    )
        .into_response()
}

async fn webui_index(State(state): State<AppState>) -> Response {
    serve_webui_file(&state, "index.html").await
}

async fn webui_file(State(state): State<AppState>, Path(path): Path<String>) -> Response {
    serve_webui_file(&state, &path).await
}

fn content_type_for_path(path: &str) -> &'static str {
    match std::path::Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
    {
        Some("html") => "text/html; charset=utf-8",
        Some("js") | Some("mjs") => "application/javascript; charset=utf-8",
        Some("css") => "text/css; charset=utf-8",
        Some("json") => "application/json",
        Some("svg") => "image/svg+xml",
        Some("png") => "image/png",
        Some("ico") => "image/x-icon",
        Some("woff") => "font/woff",
        Some("woff2") => "font/woff2",
        Some("webp") => "image/webp",
        Some("txt") => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn placeholder_html() -> String {
    "<!doctype html><html><head><title>bitmagnet-ng</title></head><body><h1>bitmagnet-ng</h1><p>Web UI assets are not built. Build webui with Bun and place output in webui/dist.</p></body></html>".to_string()
}

async fn serve_webui_file(state: &AppState, path: &str) -> Response {
    let clean = path.trim_start_matches('/');
    if clean.split('/').any(|seg| seg == ".." || seg.is_empty()) && !clean.is_empty() {
        return (StatusCode::BAD_REQUEST, "invalid path").into_response();
    }
    let candidate = if clean.is_empty() {
        "index.html"
    } else {
        clean
    };
    if let Some(dir) = &state.webui_dir {
        let dir = dir.clone();
        let mut file_path = dir.join(candidate);
        if !file_path.exists() {
            file_path = dir.join("index.html");
        }
        return match tokio::fs::read(&file_path).await {
            Ok(bytes) => {
                let content_type = content_type_for_path(file_path.to_string_lossy().as_ref());
                (
                    StatusCode::OK,
                    [(header::CONTENT_TYPE, content_type)],
                    bytes,
                )
                    .into_response()
            }
            Err(_) => (
                StatusCode::OK,
                [(header::CONTENT_TYPE, "text/html; charset=utf-8")],
                placeholder_html(),
            )
                .into_response(),
        };
    }

    let mut selected = webui_assets::FILES
        .iter()
        .find(|(name, _)| *name == candidate)
        .copied();
    if selected.is_none() && candidate != "index.html" {
        selected = webui_assets::FILES
            .iter()
            .find(|(name, _)| *name == "index.html")
            .copied();
    }
    match selected {
        Some((name, bytes)) => {
            let mut response = (
                StatusCode::OK,
                [(header::CONTENT_TYPE, content_type_for_path(name))],
                bytes.to_vec(),
            )
                .into_response();
            let cache = if name.starts_with("assets/") {
                "public, max-age=31536000, immutable"
            } else {
                "no-cache"
            };
            if let Ok(value) = HeaderValue::from_str(cache) {
                response.headers_mut().insert(header::CACHE_CONTROL, value);
            }
            response
        }
        None => (
            StatusCode::OK,
            [(header::CONTENT_TYPE, "text/html; charset=utf-8")],
            placeholder_html(),
        )
            .into_response(),
    }
}

fn session_from_headers(state: &AppState, headers: &HeaderMap) -> Option<AuthSession> {
    let mut token = None;
    if let Some(cookie_header) = headers.get(header::COOKIE).and_then(|v| v.to_str().ok()) {
        for part in cookie_header.split(';') {
            let part = part.trim();
            if let Some(value) = part.strip_prefix("bm_session=") {
                if !value.is_empty() {
                    token = Some(value.to_string());
                    break;
                }
            }
        }
    }
    if token.is_none() {
        if let Some(auth_header) = headers
            .get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
        {
            if auth_header.len() > 7 && auth_header[..7].eq_ignore_ascii_case("bearer ") {
                token = Some(auth_header[7..].trim().to_string());
            }
        }
    }
    token.and_then(|t| verify_session_with_secret(&state.session_secret, &t))
}

fn redirect_base(_state: &AppState, headers: &HeaderMap) -> String {
    if let Ok(domain) = std::env::var("LAZYCAT_APP_DOMAIN") {
        let domain = domain.trim();
        if !domain.is_empty() {
            let base_path = std::env::var("HTTP_BASE_PATH")
                .ok()
                .map(|v| normalize_base_path(&v))
                .unwrap_or_default();
            return format!("https://{}{}", domain.trim_end_matches('/'), base_path);
        }
    }
    let proto = headers
        .get("x-forwarded-proto")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("https");
    let host = headers
        .get("x-forwarded-host")
        .or_else(|| headers.get(header::HOST))
        .and_then(|v| v.to_str().ok())
        .unwrap_or("localhost:3333");
    let base_path = std::env::var("HTTP_BASE_PATH")
        .ok()
        .map(|v| normalize_base_path(&v))
        .unwrap_or_default();
    format!("{}://{}{}", proto, host, base_path)
}

async fn auth_providers(State(state): State<AppState>) -> Json<Value> {
    Json(json!({
        "authEnabled": state.auth_required(),
        "oidcEnabled": state.oidc.is_some(),
        "localEnabled": state.auth_required(),
    }))
}

async fn auth_oidc_login(State(state): State<AppState>, headers: HeaderMap) -> Response {
    let Some(oidc) = state.oidc.as_ref() else {
        return (StatusCode::NOT_FOUND, "OIDC is not configured\n").into_response();
    };
    let base = redirect_base(&state, &headers);
    match oidc.start_login(&base) {
        Ok(url) => {
            let mut response = (StatusCode::FOUND, "").into_response();
            if let Ok(location) = HeaderValue::from_str(&url) {
                response.headers_mut().insert(header::LOCATION, location);
            } else {
                return (StatusCode::INTERNAL_SERVER_ERROR, "invalid redirect url").into_response();
            }
            response
        }
        Err(err) => (StatusCode::INTERNAL_SERVER_ERROR, format!("{err}\n")).into_response(),
    }
}

async fn auth_oidc_callback(State(state): State<AppState>, RawQuery(query): RawQuery) -> Response {
    let Some(oidc) = state.oidc.as_ref() else {
        return (StatusCode::NOT_FOUND, "OIDC is not configured\n").into_response();
    };
    let params: Vec<(String, String)> = query
        .as_deref()
        .map(|q| {
            url::form_urlencoded::parse(q.as_bytes())
                .into_owned()
                .collect()
        })
        .unwrap_or_default();
    let get = |name: &str| -> Option<String> {
        params
            .iter()
            .find(|(k, _)| k == name)
            .map(|(_, v)| v.clone())
    };
    if let Some(error) = get("error") {
        let desc = get("error_description").unwrap_or_default();
        return (
            StatusCode::BAD_REQUEST,
            format!("OIDC error: {error} {desc}\n"),
        )
            .into_response();
    }
    let Some(code) = get("code") else {
        return (StatusCode::BAD_REQUEST, "missing code\n").into_response();
    };
    let Some(state_value) = get("state") else {
        return (StatusCode::BAD_REQUEST, "missing state\n").into_response();
    };
    let session = match oidc.complete_login(&code, &state_value).await {
        Ok(s) => s,
        Err(err) => {
            tracing::warn!(error = %err, "OIDC callback failed");
            return (
                StatusCode::UNAUTHORIZED,
                format!("OIDC login failed: {err}\n"),
            )
                .into_response();
        }
    };
    let token = match sign_session_with_secret(&state.session_secret, &session) {
        Ok(t) => t,
        Err(err) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                format!("session error: {err}\n"),
            )
                .into_response();
        }
    };
    let cookie =
        format!("bm_session={token}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=604800");
    let redirect = format!("{}/webui/", state.base_path);
    let mut response = (StatusCode::FOUND, "").into_response();
    if let Ok(value) = HeaderValue::from_str(&redirect) {
        response.headers_mut().insert(header::LOCATION, value);
    }
    if let Ok(value) = HeaderValue::from_str(&cookie) {
        response.headers_mut().append(header::SET_COOKIE, value);
    }
    response
}

async fn auth_me(State(state): State<AppState>, headers: HeaderMap) -> Json<Value> {
    let session = session_from_headers(&state, &headers);
    let enabled = state.auth_required();
    Json(json!({
        "enabled": enabled,
        "authenticated": session.is_some() || !enabled,
        "username": session.as_ref().map(|s| s.username.clone()).unwrap_or_default(),
        "role": session.as_ref().map(|s| s.role.clone()).unwrap_or_else(|| if enabled { "anonymous".to_string() } else { "admin".to_string() }),
        "authMethod": session.as_ref().map(|s| s.auth_method.clone()).unwrap_or_else(|| if enabled { "none".to_string() } else { "disabled".to_string() }),
    }))
}

async fn auth_logout() -> Response {
    let mut response = Json(json!({ "ok": true })).into_response();
    if let Ok(value) =
        HeaderValue::from_str("bm_session=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0")
    {
        response.headers_mut().append(header::SET_COOKIE, value);
    }
    response
}

async fn auth_middleware(
    State(state): State<AppState>,
    req: axum::extract::Request,
    next: Next,
) -> Response {
    if !state.auth_required() {
        return next.run(req).await;
    }
    let path = req.uri().path().to_string();
    let relative = if !state.base_path.is_empty() {
        path.strip_prefix(&state.base_path)
            .unwrap_or(&path)
            .to_string()
    } else {
        path.clone()
    };
    if relative.starts_with("/auth/")
        || relative == "/status"
        || relative == "/favicon.ico"
        || relative.starts_with("/webui")
        || relative.starts_with("/graphql")
        || relative.ends_with(".svg")
        || relative.ends_with(".png")
    {
        return next.run(req).await;
    }
    let session = session_from_headers(&state, req.headers());
    if session.is_none() {
        if relative.starts_with("/torznab") {
            return torznab_xml_error(StatusCode::UNAUTHORIZED, 100, "Incorrect user credentials");
        }
        if relative.starts_with("/import") || relative.starts_with("/metrics") {
            return (StatusCode::UNAUTHORIZED, "unauthorized\n").into_response();
        }
    }
    if let Some(session) = &session {
        if (relative.starts_with("/import") || relative.starts_with("/metrics"))
            && !session.is_admin()
        {
            return (StatusCode::FORBIDDEN, "forbidden\n").into_response();
        }
    }
    next.run(req).await
}

pub async fn serve(
    config: HttpConfig,
    pool: PgPool,
    shutdown: CancellationToken,
) -> std::io::Result<()> {
    let oidc = OidcClient::from_env()
        .await
        .map_err(|err| std::io::Error::other(format!("OIDC configuration error: {err}")))?;
    if oidc.is_some() {
        tracing::info!("OIDC authentication enabled");
    }
    let _ = auth::ensure_initial_admin(&pool).await;
    let session_secret =
        auth::load_or_create_session_secret(&pool, oidc.as_ref().map(|o| o.session_secret())).await;
    let local_auth_enabled = auth::env_flag("AUTH_ENABLED")
        || std::env::var("AUTH_INITIAL_ADMIN_USERNAME")
            .map(|v| !v.trim().is_empty())
            .unwrap_or(false);
    let state = AppState {
        pool,
        base_path: config.normalized_base_path(),
        webui_dir: config.webui_dir,
        oidc: oidc.map(Arc::new),
        session_secret,
        local_auth_enabled,
    };
    let router = build_router(state);
    let bind_addr = if config.local_address.starts_with(':') {
        format!("0.0.0.0{}", config.local_address)
    } else {
        config.local_address.clone()
    };
    let listener = tokio::net::TcpListener::bind(&bind_addr).await?;
    tracing::info!(addr = %listener.local_addr().unwrap_or_else(|_| "unknown".parse().unwrap()), "HTTP server listening");
    axum::serve(listener, router)
        .with_graceful_shutdown(async move {
            shutdown.cancelled().await;
        })
        .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::Request;
    use tower::ServiceExt;

    #[test]
    fn base_path_normalization_matches_go() {
        let cases = [
            ("", ""),
            ("   ", ""),
            ("/", ""),
            ("///", ""),
            ("bitmagnet", "/bitmagnet"),
            ("/bitmagnet", "/bitmagnet"),
            ("/bitmagnet/", "/bitmagnet"),
            (" /apps/bitmagnet/// ", "/apps/bitmagnet"),
        ];
        for (input, expected) in cases {
            assert_eq!(normalize_base_path(input), expected, "input={input:?}");
        }
    }

    #[tokio::test]
    async fn torznab_caps_and_webui_routes_work_without_database() {
        let pool = sqlx::postgres::PgPoolOptions::new()
            .connect_lazy("postgres://localhost/none")
            .unwrap();
        let state = AppState {
            pool,
            base_path: "/bitmagnet".to_string(),
            webui_dir: None,
            oidc: None,
            session_secret: b"test-session-secret".to_vec(),
            local_auth_enabled: false,
        };
        let app = build_router(state);
        let res = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/bitmagnet/torznab/api?t=caps")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .unwrap();
        let text = String::from_utf8_lossy(&bytes);
        assert!(text.contains("<caps>"));
        assert!(text.contains("supportedParams"));

        let res = app
            .oneshot(Request::builder().uri("/").body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert!(res.status().is_redirection());
        assert_eq!(
            res.headers().get("location").unwrap().to_str().unwrap(),
            "/bitmagnet/webui/"
        );
    }

    #[tokio::test]
    async fn oidc_middleware_enforces_session_and_allows_cookie() {
        let pool = sqlx::postgres::PgPoolOptions::new()
            .connect_lazy("postgres://localhost/none")
            .unwrap();
        let oidc = Arc::new(OidcClient::test_client());
        let state = AppState {
            pool,
            base_path: String::new(),
            webui_dir: None,
            oidc: Some(oidc.clone()),
            session_secret: oidc.session_secret().to_vec(),
            local_auth_enabled: true,
        };
        let app = build_router(state);

        let res = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/torznab/api?t=caps")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::UNAUTHORIZED);

        let res = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/webui/")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);

        let session = AuthSession {
            sub: "u1".to_string(),
            username: "alice".to_string(),
            role: "admin".to_string(),
            auth_method: "oidc".to_string(),
        };
        let token = oidc.sign_session(&session).unwrap();
        let res = app
            .oneshot(
                Request::builder()
                    .uri("/torznab/api?t=caps")
                    .header("cookie", format!("bm_session={token}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn embedded_webui_index_is_served() {
        let pool = sqlx::postgres::PgPoolOptions::new()
            .connect_lazy("postgres://localhost/none")
            .unwrap();
        let state = AppState {
            pool,
            base_path: String::new(),
            webui_dir: None,
            oidc: None,
            session_secret: b"test-session-secret".to_vec(),
            local_auth_enabled: false,
        };
        let app = build_router(state);
        let res = app
            .oneshot(
                Request::builder()
                    .uri("/webui/")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .unwrap();
        let text = String::from_utf8_lossy(&bytes);
        assert!(text.contains("<div id=\"root\">"), "got: {text}");
        assert!(text.contains("assets/"));
    }
}
