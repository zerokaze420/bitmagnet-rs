use crate::protocol::metainfo::{FileInfo, Info};
use regex::Regex;
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::OnceLock;

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Classification {
    pub content_type: Option<String>,
    pub title: String,
    pub video_resolution: Option<String>,
    pub video_source: Option<String>,
    pub video_codec: Option<String>,
    pub video_3d: Option<String>,
    pub video_modifier: Option<String>,
    pub release_group: Option<String>,
    pub episodes: Option<Value>,
    pub languages: Option<Value>,
}

fn extension_of(path: &str) -> String {
    Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
}

fn is_ext(ext: &str, list: &[&str]) -> bool {
    list.contains(&ext)
}

const VIDEO_EXTS: &[&str] = &[
    "mp4", "mkv", "avi", "mov", "wmv", "flv", "m4v", "mpg", "mpeg", "ts", "vob", "webm",
];
const IMAGE_EXTS: &[&str] = &["jpg", "jpeg", "png", "gif", "bmp", "webp"];
const AUDIO_EXTS: &[&str] = &[
    "mp3", "wav", "flac", "aac", "ogg", "m4a", "m4b", "mid", "dsf",
];
const AUDIOBOOK_EXTS: &[&str] = &["m4b"];
const COMIC_EXTS: &[&str] = &["cb7", "cba", "cbr", "cbt", "cbz"];
const EBOOK_EXTS: &[&str] = &[
    "azw", "azw3", "azw4", "azw8", "chm", "doc", "docx", "djvu", "epub", "lit", "mobi", "odt",
    "pdf", "rtf",
];
const SOFTWARE_EXTS: &[&str] = &[
    "exe", "msi", "dmg", "pkg", "deb", "rpm", "appimage", "apk", "iso", "img", "bin", "cue", "zip",
    "rar", "7z", "tar", "gz", "bz2",
];
const ARCHIVE_EXTS: &[&str] = &["zip", "rar", "tar", "gz", "7z", "iso", "bz2", "bin", "cue"];

fn keywords_xxx_strong() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"(?i)(xxx|porn|hentai|jav\b|onlyfans|brazzers|bangbros|adult|nsfw)").unwrap()
    })
}

fn keywords_audiobook() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"(?i)(audiobooks?|unabridged|narrated)").unwrap())
}

fn keywords_music() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"(?i)(flac|mp3|320kbps|discography|vinyl|web-?flac|album|ost)").unwrap()
    })
}

fn episode_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"(?i)(?:s([0-9]{1,2})[._ -]*e([0-9]{1,4})|([0-9]{1,2})x([0-9]{2,4})|season[._ -]+([0-9]{1,2})|第([0-9]{1,2})季|第([0-9]{1,4})[集話话回])").unwrap()
    })
}

fn resolution_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"(?i)(4320p|2160p|4k|uhd|1440p|1080p|720p|576p|540p|480p|360p)").unwrap()
    })
}

fn release_group_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"-([A-Za-z0-9][A-Za-z0-9._]*)$").unwrap())
}

pub fn classify(info: &Info) -> Classification {
    let name = info.best_name().to_string();
    let lower = name.to_ascii_lowercase();
    let mut video_size = 0i64;
    let mut image_size = 0i64;
    let mut audio_size = 0i64;
    let mut audiobook_size = 0i64;
    let mut comic_size = 0i64;
    let mut ebook_size = 0i64;
    let mut software_size = 0i64;
    let mut has_files = !info.files.is_empty();

    let files: Vec<FileInfo> = if has_files {
        info.files.clone()
    } else {
        has_files = false;
        vec![FileInfo {
            length: info.length,
            path: vec![name.clone()],
            attr: None,
        }]
    };

    let mut file_names = Vec::with_capacity(files.len());
    for file in &files {
        let display = if has_files {
            file.display_path(info)
        } else {
            name.clone()
        };
        file_names.push(display.clone());
        let ext = extension_of(&display);
        let size = file.length.max(0);
        if is_ext(&ext, VIDEO_EXTS) {
            video_size += size;
        } else if is_ext(&ext, IMAGE_EXTS) {
            image_size += size;
        } else if is_ext(&ext, AUDIOBOOK_EXTS) {
            audiobook_size += size;
            audio_size += size;
        } else if is_ext(&ext, AUDIO_EXTS) {
            audio_size += size;
        } else if is_ext(&ext, COMIC_EXTS) {
            comic_size += size;
        } else if is_ext(&ext, EBOOK_EXTS) {
            ebook_size += size;
        } else if is_ext(&ext, SOFTWARE_EXTS) {
            software_size += size;
        }
    }

    let has_video = video_size > 0 || is_ext(&extension_of(&name), VIDEO_EXTS);
    let has_audio = audio_size > 0;
    let has_image = image_size > 0;
    let has_xxx_strong = keywords_xxx_strong().is_match(&lower);
    let episode_match = episode_regex().is_match(&lower);

    let mut content_type = None;
    if has_xxx_strong && (has_video || has_image) {
        content_type = Some("xxx".to_string());
    } else if episode_match && (video_size > 100_000_000 || !has_files) {
        content_type = Some("tv_show".to_string());
    } else if has_video {
        content_type = Some("movie".to_string());
    } else if audiobook_size > 0 || keywords_audiobook().is_match(&lower) {
        content_type = Some("audiobook".to_string());
    } else if comic_size > 0 {
        content_type = Some("comic".to_string());
    } else if ebook_size > 0 {
        content_type = Some("ebook".to_string());
    } else if has_audio && (audio_size > 50_000_000 || keywords_music().is_match(&lower)) {
        content_type = Some("music".to_string());
    } else if software_size > 0 || is_ext(&extension_of(&name), SOFTWARE_EXTS) {
        content_type = Some("software".to_string());
    } else if has_xxx_strong {
        content_type = Some("xxx".to_string());
    }

    let mut classification = Classification {
        content_type,
        title: strip_extension(&name),
        ..Default::default()
    };

    if
    // parse video attributes when relevant
    matches!(
        classification.content_type.as_deref(),
        Some("movie") | Some("tv_show") | Some("xxx")
    ) || video_size > 100_000_000
    {
        parse_video_attributes(&name, &lower, &mut classification);
    }
    if let Some(caps) = episode_regex().captures(&lower) {
        let mut seasons: BTreeMap<i32, BTreeSet<i32>> = BTreeMap::new();
        let season = caps
            .get(1)
            .or_else(|| caps.get(3))
            .or_else(|| caps.get(5))
            .or_else(|| caps.get(6))
            .and_then(|m| m.as_str().parse::<i32>().ok());
        let episode = caps
            .get(2)
            .or_else(|| caps.get(4))
            .or_else(|| caps.get(7))
            .and_then(|m| m.as_str().parse::<i32>().ok());
        if let Some(season) = season {
            let set = seasons.entry(season).or_default();
            if let Some(ep) = episode {
                set.insert(ep);
            }
        }
        if !seasons.is_empty() {
            let mut map = serde_json::Map::new();
            for (season, eps) in seasons {
                let mut ep_map = serde_json::Map::new();
                for ep in eps {
                    ep_map.insert(ep.to_string(), json!({}));
                }
                if ep_map.is_empty() {
                    map.insert(season.to_string(), json!({}));
                } else {
                    map.insert(season.to_string(), Value::Object(ep_map));
                }
            }
            classification.episodes = Some(Value::Object(map));
        }
    }
    let base_for_group = strip_extension(&name);
    if let Some(caps) = release_group_regex().captures(&base_for_group) {
        if let Some(group) = caps.get(1) {
            let group = group.as_str().trim_matches(|c: char| !c.is_alphanumeric());
            if !group.is_empty() && group.len() <= 32 && !group.chars().all(|c| c.is_ascii_digit())
            {
                classification.release_group = Some(group.to_string());
            }
        }
    }
    let _ = file_names;
    let _ = ARCHIVE_EXTS;
    classification
}

fn strip_extension(name: &str) -> String {
    let path = Path::new(name);
    match (path.file_stem(), path.extension()) {
        (Some(stem), Some(_)) if !stem.is_empty() => stem.to_string_lossy().into_owned(),
        _ => name.to_string(),
    }
}

fn parse_video_attributes(name: &str, lower: &str, out: &mut Classification) {
    if let Some(caps) = resolution_regex().captures(lower) {
        let label = caps.get(1).unwrap().as_str();
        out.video_resolution = Some(
            match label {
                "4320p" => "V4320p",
                "2160p" | "4k" | "uhd" => "V2160p",
                "1440p" => "V1440p",
                "1080p" => "V1080p",
                "720p" => "V720p",
                "576p" => "V576p",
                "540p" => "V540p",
                "480p" => "V480p",
                "360p" => "V360p",
                _ => "V1080p",
            }
            .to_string(),
        );
    }
    let source = if lower.contains("web-dl") || lower.contains("webdl") || lower.contains("web.dl")
    {
        Some("WEBDL")
    } else if lower.contains("webrip") || lower.contains("web-rip") || lower.contains("web.rip") {
        Some("WEBRip")
    } else if lower.contains("bluray")
        || lower.contains("blu-ray")
        || lower.contains("bdrip")
        || lower.contains("brrip")
    {
        Some("BluRay")
    } else if lower.contains("dvdrip") || lower.contains("dvd") {
        Some("DVD")
    } else if lower.contains("hdtv") || lower.contains("tvrip") {
        Some("TV")
    } else if lower.contains("telesync") || lower.contains("ts") && lower.contains("cam") {
        Some("TELESYNC")
    } else if lower.contains("telecine") {
        Some("TELECINE")
    } else if lower.contains("workprint") {
        Some("WORKPRINT")
    } else if lower.contains("camrip") || lower.contains("hdcam") || lower.contains("cam") {
        Some("CAM")
    } else {
        None
    };
    out.video_source = source.map(str::to_string);
    out.video_codec = if lower.contains("av1") {
        Some("AV1")
    } else if lower.contains("x265")
        || lower.contains("h.265")
        || lower.contains("h265")
        || lower.contains("hevc")
    {
        Some("x265")
    } else if lower.contains("x264") {
        Some("x264")
    } else if lower.contains("h.264") || lower.contains("h264") {
        Some("H264")
    } else if lower.contains("xvid") {
        Some("XviD")
    } else if lower.contains("divx") {
        Some("DivX")
    } else if lower.contains("mpeg2") {
        Some("MPEG2")
    } else if lower.contains("mpeg4") {
        Some("MPEG4")
    } else {
        None
    }
    .map(str::to_string);
    out.video_modifier = if lower.contains("remux") {
        Some("REMUX")
    } else if lower.contains("brdisk") {
        Some("BRDISK")
    } else if lower.contains("rawhd") {
        Some("RAWHD")
    } else if lower.contains("screener") {
        Some("SCREENER")
    } else if lower.contains("regional") {
        Some("REGIONAL")
    } else {
        None
    }
    .map(str::to_string);
    out.video_3d = if (lower.contains("3d") || lower.contains("sbs"))
        && (lower.contains("hsbs") || lower.contains(" sbs") || lower.contains(".sbs"))
    {
        Some("V3DSBS")
    } else if lower.contains("3d")
        && (lower.contains("hou") || lower.contains("ou") || lower.contains("half-ou"))
    {
        Some("V3DOU")
    } else if lower.contains("3d") {
        Some("V3D")
    } else {
        None
    }
    .map(str::to_string);
    let _ = name;
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::metainfo::FileInfo;

    fn movie_info() -> Info {
        Info {
            name: "Dune.Part.Two.2024.2160p.WEB-DL.x265.REMUX-GROUP.mkv".to_string(),
            length: 4_000_000_000,
            ..Default::default()
        }
    }

    #[test]
    fn classifies_movie_with_video_attributes() {
        let c = classify(&movie_info());
        assert_eq!(c.content_type.as_deref(), Some("movie"));
        assert_eq!(c.video_resolution.as_deref(), Some("V2160p"));
        assert_eq!(c.video_source.as_deref(), Some("WEBDL"));
        assert_eq!(c.video_codec.as_deref(), Some("x265"));
        assert_eq!(c.video_modifier.as_deref(), Some("REMUX"));
        assert_eq!(c.release_group.as_deref(), Some("GROUP"));
        assert_eq!(c.title, "Dune.Part.Two.2024.2160p.WEB-DL.x265.REMUX-GROUP");
    }

    #[test]
    fn classifies_tv_and_episodes() {
        let info = Info {
            name: "Severance.S02E01.1080p.WEB-DL".to_string(),
            files: vec![FileInfo {
                path: vec!["Severance.S02E01.1080p.WEB-DL.mkv".to_string()],
                length: 2_000_000_000,
                attr: None,
            }],
            ..Default::default()
        };
        let c = classify(&info);
        assert_eq!(c.content_type.as_deref(), Some("tv_show"));
        assert!(c.episodes.is_some());
        assert_eq!(c.video_resolution.as_deref(), Some("V1080p"));
    }

    #[test]
    fn classifies_other_content_types() {
        let ebook = Info {
            name: "Some.Book.epub".to_string(),
            files: vec![FileInfo {
                path: vec!["Some.Book.epub".to_string()],
                length: 1_000_000,
                attr: None,
            }],
            ..Default::default()
        };
        assert_eq!(classify(&ebook).content_type.as_deref(), Some("ebook"));

        let music = Info {
            name: "Artist.Discography.FLAC".to_string(),
            files: vec![FileInfo {
                path: vec!["track.flac".to_string()],
                length: 60_000_000,
                attr: None,
            }],
            ..Default::default()
        };
        assert_eq!(classify(&music).content_type.as_deref(), Some("music"));

        let software = Info {
            name: "Tool.Installer.exe".to_string(),
            length: 20_000_000,
            ..Default::default()
        };
        assert_eq!(
            classify(&software).content_type.as_deref(),
            Some("software")
        );

        let xxx = Info {
            name: "Some.XXX.1080p.mp4".to_string(),
            length: 1_000_000_000,
            ..Default::default()
        };
        assert_eq!(classify(&xxx).content_type.as_deref(), Some("xxx"));
    }
}
