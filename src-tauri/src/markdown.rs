//! Lectura de enlaces `[[nota]]` y etiquetas `#tema` dentro del Markdown.
//! Todo lo que está dentro de código se ignora.

use std::ops::Range;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WikiLink {
    pub target: String,
    pub label: Option<String>,
    range: Range<usize>,
}

impl WikiLink {
    /// Título sin la sección: `Docker#Redes` → `Docker`.
    pub fn base(&self) -> &str {
        match self.target.split_once('#') {
            Some((base, _)) if !base.trim().is_empty() => base.trim(),
            _ => &self.target,
        }
    }
}

fn code_ranges(content: &str) -> Vec<Range<usize>> {
    let mut ranges = Vec::new();
    let mut offset = 0;
    let mut fence: Option<(char, usize, usize)> = None;
    let mut prose: Vec<Range<usize>> = Vec::new();
    for line in content.split_inclusive('\n') {
        let trimmed = line.trim_start();
        let marker = trimmed.chars().next().unwrap_or(' ');
        let length = trimmed.chars().take_while(|value| *value == marker).count();
        let is_marker = matches!(marker, '`' | '~') && length >= 3;
        match fence {
            Some((open, size, start)) => {
                if is_marker
                    && marker == open
                    && length >= size
                    && trimmed[length..].trim().is_empty()
                {
                    ranges.push(start..offset + line.len());
                    fence = None;
                }
            }
            None if is_marker => fence = Some((marker, length, offset)),
            None => prose.push(offset..offset + line.len()),
        }
        offset += line.len();
    }
    if let Some((_, _, start)) = fence {
        ranges.push(start..content.len());
    }
    for block in prose {
        let bytes = &content.as_bytes()[block.clone()];
        let mut index = 0;
        while index < bytes.len() {
            if bytes[index] != b'`' {
                index += 1;
                continue;
            }
            let size = bytes[index..].iter().take_while(|b| **b == b'`').count();
            let mut cursor = index + size;
            let mut closing = None;
            while cursor < bytes.len() {
                if bytes[cursor] == b'`' {
                    let run = bytes[cursor..].iter().take_while(|b| **b == b'`').count();
                    if run == size {
                        closing = Some(cursor + run);
                        break;
                    }
                    cursor += run;
                } else {
                    cursor += 1;
                }
            }
            if let Some(end) = closing {
                ranges.push(block.start + index..block.start + end);
                index = end;
            } else {
                index += size;
            }
        }
    }
    ranges
}

fn inside(ranges: &[Range<usize>], position: usize) -> bool {
    ranges.iter().any(|range| range.contains(&position))
}

pub fn extract_links(content: &str) -> Vec<WikiLink> {
    let code = code_ranges(content);
    let mut links = Vec::new();
    let mut cursor = 0;
    while let Some(found) = content[cursor..].find("[[") {
        let start = cursor + found;
        let inner = start + 2;
        let Some(length) = content[inner..].find("]]") else {
            break;
        };
        // `[[Docker [curso]]]`: el cierre real es el final de la corrida de `]`.
        let extra = content[inner + length + 2..]
            .bytes()
            .take_while(|byte| *byte == b']')
            .count();
        let end = inner + length + extra;
        let text = &content[inner..end];
        cursor = end + 2;
        if text.contains('\n') || inside(&code, start) {
            if text.contains('\n') {
                cursor = inner;
            }
            continue;
        }
        let (target, label) = match text.split_once('|') {
            Some((target, label)) => (target.trim_end_matches('\\'), Some(label.trim())),
            None => (text, None),
        };
        let target = target.trim();
        if target.is_empty() {
            continue;
        }
        links.push(WikiLink {
            target: target.to_owned(),
            label: label.filter(|value| !value.is_empty()).map(str::to_owned),
            range: start..end + 2,
        });
    }
    links
}

/// Reescribe los enlaces a `old_title`. Devuelve `None` si no hay nada que cambiar.
pub fn rename_links(content: &str, old_title: &str, new_title: &str) -> Option<String> {
    let old_key = old_title.trim().to_lowercase();
    let mut output = String::with_capacity(content.len());
    let mut cursor = 0;
    let mut changed = false;
    for link in extract_links(content) {
        let section = if link.target.to_lowercase() == old_key {
            Some("")
        } else if link.base().to_lowercase() == old_key {
            link.target.find('#').map(|index| &link.target[index..])
        } else {
            None
        };
        let Some(section) = section else { continue };
        output.push_str(&content[cursor..link.range.start]);
        output.push_str("[[");
        output.push_str(new_title);
        output.push_str(section);
        if let Some(label) = &link.label {
            output.push('|');
            output.push_str(label);
        }
        output.push_str("]]");
        cursor = link.range.end;
        changed = true;
    }
    if !changed {
        return None;
    }
    output.push_str(&content[cursor..]);
    (output != content).then_some(output)
}

fn is_tag_character(character: char) -> bool {
    character.is_alphanumeric() || matches!(character, '_' | '-' | '/')
}

pub fn clean_tag(value: &str) -> Option<String> {
    let tag: String = value
        .trim()
        .trim_start_matches('#')
        .chars()
        .map(|character| {
            if character.is_whitespace() {
                '-'
            } else {
                character
            }
        })
        .filter(|character| is_tag_character(*character))
        .take(60)
        .collect();
    let tag = tag
        .trim_matches(|value| matches!(value, '-' | '/'))
        .to_owned();
    tag.chars().any(char::is_alphabetic).then_some(tag)
}

pub fn extract_tags(content: &str) -> Vec<String> {
    let code = code_ranges(content);
    let mut tags: Vec<String> = Vec::new();
    let mut previous: Option<char> = None;
    for (position, character) in content.char_indices() {
        let starts = character == '#'
            && previous.is_none_or(|value| value.is_whitespace() || value == '(')
            && !inside(&code, position);
        previous = Some(character);
        if !starts {
            continue;
        }
        let raw: String = content[position + 1..]
            .chars()
            .take_while(|value| is_tag_character(*value))
            .collect();
        if let Some(tag) = clean_tag(&raw) {
            if !tags
                .iter()
                .any(|known| known.to_lowercase() == tag.to_lowercase())
            {
                tags.push(tag);
            }
        }
    }
    tags
}

#[cfg(test)]
mod tests {
    use super::*;

    fn targets(content: &str) -> Vec<String> {
        extract_links(content)
            .into_iter()
            .map(|link| link.target)
            .collect()
    }

    #[test]
    fn reads_links_with_alias_section_and_brackets() {
        let content = "[[Docker]] y [[Redes|las redes]] y [[Linux#Permisos]] y [[Git [curso]]]";
        assert_eq!(
            targets(content),
            ["Docker", "Redes", "Linux#Permisos", "Git [curso]"]
        );
        assert_eq!(
            extract_links(content)[1].label.as_deref(),
            Some("las redes")
        );
        assert_eq!(extract_links(content)[2].base(), "Linux");
    }

    #[test]
    fn ignores_links_and_tags_inside_code() {
        let content = "`[[No]] #no`\n```\n[[Tampoco]] #tampoco\n```\n[[Sí]] #sí";
        assert_eq!(targets(content), ["Sí"]);
        assert_eq!(extract_tags(content), ["sí"]);
    }

    #[test]
    fn unfinished_links_do_not_hide_later_ones() {
        assert_eq!(targets("[[sin cerrar\n[[Buena]]"), ["Buena"]);
        assert!(targets("[[]] [[ | x]]").is_empty());
    }

    #[test]
    fn renaming_keeps_alias_section_and_code() {
        let content = "[[docker]] [[Docker|contenedores]] [[Docker#Redes]] `[[Docker]]` [[Otra]]";
        assert_eq!(
            rename_links(content, "Docker", "Podman").as_deref(),
            Some("[[Podman]] [[Podman|contenedores]] [[Podman#Redes]] `[[Docker]]` [[Otra]]")
        );
        assert_eq!(rename_links("nada", "Docker", "Podman"), None);
    }

    #[test]
    fn tags_skip_headings_colors_numbers_and_urls() {
        let content =
            "# Título\n{{color=#b45309}}x{{/color}} #123 http://a.cl/#ancla (#redes) #Redes #a/b";
        assert_eq!(extract_tags(content), ["redes", "a/b"]);
    }
}
