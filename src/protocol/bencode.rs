pub fn prefix_len(bytes: &[u8]) -> Result<usize, String> {
    let mut index = 0;
    scan_value(bytes, &mut index, 0)?;
    Ok(index)
}

fn scan_value(bytes: &[u8], index: &mut usize, depth: usize) -> Result<(), String> {
    if depth > 64 {
        return Err("bencode nesting too deep".to_string());
    }
    let Some(&first) = bytes.get(*index) else {
        return Err("unexpected end of bencode input".to_string());
    };
    match first {
        b'i' => {
            *index += 1;
            let start = *index;
            while let Some(&b) = bytes.get(*index) {
                if b == b'e' {
                    if *index == start {
                        return Err("empty bencode integer".to_string());
                    }
                    *index += 1;
                    return Ok(());
                }
                if !(b == b'-' || b.is_ascii_digit()) {
                    return Err("invalid bencode integer".to_string());
                }
                *index += 1;
            }
            Err("unterminated bencode integer".to_string())
        }
        b'l' => {
            *index += 1;
            while bytes.get(*index) != Some(&b'e') {
                if *index >= bytes.len() {
                    return Err("unterminated bencode list".to_string());
                }
                scan_value(bytes, index, depth + 1)?;
            }
            *index += 1;
            Ok(())
        }
        b'd' => {
            *index += 1;
            while bytes.get(*index) != Some(&b'e') {
                if *index >= bytes.len() {
                    return Err("unterminated bencode dict".to_string());
                }
                scan_bytes(bytes, index)?;
                scan_value(bytes, index, depth + 1)?;
            }
            *index += 1;
            Ok(())
        }
        b'0'..=b'9' => scan_bytes(bytes, index),
        _ => Err(format!("invalid bencode token: {first}")),
    }
}

fn scan_bytes(bytes: &[u8], index: &mut usize) -> Result<(), String> {
    let start = *index;
    while let Some(&b) = bytes.get(*index) {
        if b == b':' {
            let len_str = std::str::from_utf8(&bytes[start..*index]).map_err(|e| e.to_string())?;
            let len: usize = len_str
                .parse()
                .map_err(|e: std::num::ParseIntError| e.to_string())?;
            *index += 1;
            let end = index
                .checked_add(len)
                .ok_or_else(|| "bencode length overflow".to_string())?;
            if end > bytes.len() {
                return Err("bencode string out of bounds".to_string());
            }
            *index = end;
            return Ok(());
        }
        if !b.is_ascii_digit() {
            return Err("invalid bencode string length".to_string());
        }
        *index += 1;
    }
    Err("unterminated bencode string length".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_prefix_lengths() {
        let cases: &[(&[u8], usize)] = &[
            (b"i123e", 5),
            (b"5:hello", 7),
            (b"l5:hello3:byee", 14),
            (b"d8:msg_typei1e5:piecei0ee", 25),
        ];
        for (input, expected) in cases {
            assert_eq!(prefix_len(input).unwrap(), *expected, "input={input:?}");
        }
        assert!(prefix_len(b"d3:foo").is_err());
    }
}
