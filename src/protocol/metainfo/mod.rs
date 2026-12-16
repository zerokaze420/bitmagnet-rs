pub mod banning;
pub mod requester;

use crate::protocol::id::Id;
use bendy::decoding::{Decoder, FromBencode};
use bendy::value::Value;
use sha1::{Digest, Sha1};
use std::collections::BTreeMap;

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct FileInfo {
    pub length: i64,
    pub path: Vec<String>,
    pub attr: Option<String>,
}

impl FileInfo {
    pub fn display_path(&self, info: &Info) -> String {
        let mut parts = vec![info.name.clone()];
        parts.extend(self.path.iter().cloned());
        parts.join("/")
    }

    pub fn best_path(&self) -> &[String] {
        &self.path
    }
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Info {
    pub name: String,
    pub length: i64,
    pub files: Vec<FileInfo>,
    pub piece_length: i64,
    pub pieces: Vec<u8>,
    pub private: Option<bool>,
    pub meta_version: Option<i64>,
    pub file_tree: Option<BTreeMap<String, Value<'static>>>,
}

impl Info {
    pub fn best_name(&self) -> &str {
        &self.name
    }

    pub fn total_length(&self) -> i64 {
        if self.files.is_empty() {
            self.length
        } else {
            self.files.iter().map(|f| f.length).sum()
        }
    }

    pub fn is_padding_file(&self, file: &FileInfo) -> bool {
        is_padding_file(file, self)
    }
}

pub fn is_padding_file(file: &FileInfo, info: &Info) -> bool {
    if file
        .attr
        .as_deref()
        .map(|a| a.contains('p'))
        .unwrap_or(false)
    {
        return true;
    }
    let segments = file.best_path();
    if let Some(last) = segments.last() {
        if last.starts_with("_____padding_file_") {
            return true;
        }
    }
    if segments.len() > 1 {
        for i in 0..segments.len() - 1 {
            if segments[i] != ".pad" {
                continue;
            }
            if let Ok(size) = segments[i + 1].parse::<i64>() {
                if size == file.length {
                    return true;
                }
            }
        }
    }
    let _ = info;
    false
}

#[derive(Debug, thiserror::Error)]
pub enum MetainfoError {
    #[error("info bytes have wrong hash")]
    WrongHash,
    #[error("bencode decode failed: {0}")]
    Bencode(String),
    #[error("invalid metainfo: {0}")]
    Invalid(String),
}

pub fn parse_meta_info_bytes(info_hash: Id, bytes: &[u8]) -> Result<Info, MetainfoError> {
    let mut hasher = Sha1::new();
    hasher.update(bytes);
    let digest = hasher.finalize();
    if &digest[..] != info_hash.bytes() {
        return Err(MetainfoError::WrongHash);
    }
    parse_info_dict(bytes)
}

pub fn parse_info_dict(bytes: &[u8]) -> Result<Info, MetainfoError> {
    let mut decoder = Decoder::new(bytes).with_max_depth(16);
    let object = decoder
        .next_object()
        .map_err(|e| MetainfoError::Bencode(e.to_string()))?
        .ok_or_else(|| MetainfoError::Bencode("empty info dictionary".to_string()))?;
    let value = <Value<'_> as FromBencode>::decode_bencode_object(object)
        .map_err(|e| MetainfoError::Bencode(e.to_string()))?
        .into_owned();
    let dict = match value {
        Value::Dict(d) => d,
        other => {
            return Err(MetainfoError::Invalid(format!(
                "expected dict, got {other:?}"
            )))
        }
    };

    fn lookup<'a, 'b, 'c>(
        dict: &'a BTreeMap<std::borrow::Cow<'b, [u8]>, Value<'c>>,
        key: &str,
    ) -> Option<&'a Value<'c>> {
        dict.iter()
            .find(|(k, _)| k.as_ref() == key.as_bytes())
            .map(|(_, v)| v)
    }

    let name = lookup(&dict, "name")
        .and_then(value_to_string)
        .unwrap_or_default();
    let length = lookup(&dict, "length").and_then(value_to_i64).unwrap_or(0);
    let pieces = lookup(&dict, "pieces")
        .and_then(value_to_bytes)
        .unwrap_or_default();
    let piece_length = lookup(&dict, "piece length")
        .and_then(value_to_i64)
        .unwrap_or(0);
    let private = lookup(&dict, "private")
        .and_then(value_to_i64)
        .map(|v| v != 0);
    let meta_version = lookup(&dict, "meta version").and_then(value_to_i64);

    let mut files = Vec::new();
    if let Some(Value::List(list)) = lookup(&dict, "files") {
        for item in list {
            if let Value::Dict(fdict) = item {
                let f_len = lookup(fdict, "length").and_then(value_to_i64).unwrap_or(0);
                let mut path = Vec::new();
                if let Some(Value::List(parts)) = lookup(fdict, "path") {
                    for part in parts {
                        if let Some(s) = value_to_string(part) {
                            path.push(s);
                        }
                    }
                }
                let attr = lookup(fdict, "attr").and_then(value_to_string);
                files.push(FileInfo {
                    length: f_len,
                    path,
                    attr,
                });
            }
        }
    }

    let file_tree = lookup(&dict, "file tree").and_then(|v| match v {
        Value::Dict(d) => Some(
            d.iter()
                .map(|(k, v)| {
                    (
                        String::from_utf8_lossy(k).into_owned(),
                        v.clone().into_owned(),
                    )
                })
                .collect(),
        ),
        _ => None,
    });

    Ok(Info {
        name,
        length,
        files,
        piece_length,
        pieces,
        private,
        meta_version,
        file_tree,
    })
}

fn value_to_i64(v: &Value<'_>) -> Option<i64> {
    match v {
        Value::Integer(i) => Some(*i),
        _ => None,
    }
}

fn value_to_bytes(v: &Value<'_>) -> Option<Vec<u8>> {
    match v {
        Value::Bytes(b) => Some(b.to_vec()),
        _ => None,
    }
}

fn value_to_string(v: &Value<'_>) -> Option<String> {
    match v {
        Value::Bytes(b) => String::from_utf8(b.to_vec()).ok(),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_padding_files() {
        let info = Info::default();
        assert!(is_padding_file(
            &FileInfo {
                attr: Some("p".to_string()),
                ..Default::default()
            },
            &info
        ));
        assert!(is_padding_file(
            &FileInfo {
                path: vec!["_____padding_file_0".to_string()],
                ..Default::default()
            },
            &info
        ));
        assert!(is_padding_file(
            &FileInfo {
                path: vec![".pad".to_string(), "123".to_string()],
                length: 123,
                ..Default::default()
            },
            &info
        ));
        assert!(!is_padding_file(
            &FileInfo {
                path: vec![".pad".to_string(), "123".to_string()],
                length: 124,
                ..Default::default()
            },
            &info
        ));
    }

    #[test]
    fn parse_v1_info_dict_and_verify_hash() {
        let info_bytes = b"d6:lengthi12345e4:name8:test.bin12:piece lengthi16384e6:pieces20:01234567890123456789ee";
        let mut hasher = Sha1::new();
        hasher.update(info_bytes);
        let digest: [u8; 20] = hasher.finalize().into();
        let info = parse_meta_info_bytes(Id(digest), info_bytes).unwrap();
        assert_eq!(info.name, "test.bin");
        assert_eq!(info.total_length(), 12345);
        assert_eq!(info.piece_length, 16384);

        let mut wrong = digest;
        wrong[0] ^= 1;
        assert!(matches!(
            parse_meta_info_bytes(Id(wrong), info_bytes),
            Err(MetainfoError::WrongHash)
        ));
    }
}
