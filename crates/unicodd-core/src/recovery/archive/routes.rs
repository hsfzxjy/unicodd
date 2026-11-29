use icu_normalizer::uts46::Uts46Mapper;
use idna::uts46::{AsciiDenyList, DnsLength, Hyphens, Uts46};
use percent_encoding::percent_decode_str;
use serde::{Deserialize, Serialize};

use super::{inspect_non_ascii, Archive, EngineError, Report, Source};
use crate::recovery::bad_input;

pub(super) const PROFILE: &str = "UTS #46 · Unicode 15.1 · STD3 / Bidi / ContextJ";

#[derive(Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub(super) enum Profile {
    Transitional,
    Nontransitional,
}

#[derive(Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Endpoint {
    pub id: String,
    pub host: String,
    pub owner: String,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(super) struct Route {
    pub receipt: String,
    pub endpoint: String,
    pub host: String,
    pub path: String,
    pub status: u16,
}

// The virtual gateway accepts absolute HTTPS IRIs with DNS authorities, no userinfo,
// port other than 443, query, or fragment. Path segments use exact decoded UTF-8.
// Escaped separators and dot segments are outside this archive resource protocol.
fn decode(text: &str) -> Result<String, &'static str> {
    for (index, _) in text.match_indices('%') {
        if !text
            .as_bytes()
            .get(index + 1..index + 3)
            .is_some_and(|hex| hex.iter().all(u8::is_ascii_hexdigit))
        {
            return Err("Incomplete or invalid percent escape.");
        }
    }
    percent_decode_str(text)
        .decode_utf8()
        .map(|value| value.into_owned())
        .map_err(|_| "Percent escapes must decode to strict UTF-8.")
}

fn parse(url: &str) -> Result<(&str, String, &str), &'static str> {
    if url.chars().any(|c| c.is_whitespace() || c.is_control()) || url.contains(['?', '#', '\\']) {
        return Err(
            "Whitespace, control characters, queries and fragments are outside this URL profile.",
        );
    }
    let (scheme, rest) = url
        .split_once("://")
        .ok_or("Supply an absolute HTTPS URL.")?;
    if !scheme.eq_ignore_ascii_case("https") {
        return Err("Only HTTPS is enabled in this gateway profile.");
    }
    let path_start = rest.find('/').unwrap_or(rest.len());
    let (authority, path) = rest.split_at(path_start);
    Ok((
        authority,
        dns_host(authority)?,
        if path.is_empty() { "/" } else { path },
    ))
}

fn dns_host(authority: &str) -> Result<String, &'static str> {
    let host = authority.strip_suffix(":443").unwrap_or(authority);
    let host = decode(host)?;
    if host.is_empty() || host.contains(['@', ':', '[', ']', '/', '\\', '?', '#', '%']) {
        return Err("Use a DNS host and optional default port, without credentials.");
    }
    Ok(host)
}

fn resource_path(path: &str) -> Result<String, &'static str> {
    let parts = path
        .split('/')
        .map(|part| {
            let part = decode(part)?;
            if matches!(part.as_str(), "." | "..")
                || part.contains(['/', '\\'])
                || part.chars().any(char::is_control)
            {
                return Err(
                    "A resource segment cannot contain a dot segment, separator, or control.",
                );
            }
            Ok(part)
        })
        .collect::<Result<Vec<_>, _>>()?;
    Ok(parts.join("/"))
}

fn transitional(host: &str) -> String {
    // UTS #46 §4: apply the historical deviation mappings before mapping/NFC.
    // A-labels remain ASCII here and are decoded and validated by UTS #46 itself.
    let mut result = String::with_capacity(host.len());
    for scalar in host.chars() {
        match scalar {
            'ß' | 'ẞ' => result.push_str("ss"),
            'ς' => result.push('σ'),
            '\u{200C}' | '\u{200D}' => {}
            other => result.push(other),
        }
    }
    result
}

fn ascii(host: &str) -> Result<String, idna::Errors> {
    Uts46::new()
        .to_ascii(
            host.as_bytes(),
            AsciiDenyList::STD3,
            Hyphens::Check,
            DnsLength::VerifyAllowRootDot,
        )
        .map(|result| result.trim_end_matches('.').to_owned())
}

pub(super) fn canonical_host(host: &str) -> bool {
    host.ends_with(".test") && ascii(host).is_ok_and(|mapped| host == mapped)
}

pub(super) fn canonical_path(path: &str) -> bool {
    path.starts_with('/')
        && !path.contains(['?', '#', '%'])
        && resource_path(path).is_ok_and(|decoded| decoded == path)
}

pub(super) fn authorized(archive: &Archive, source: &Source, route: &Route) -> bool {
    route.receipt == source.id
        && route.endpoint == source.endpoint
        && route.status == 202
        && archive.endpoints.iter().any(|endpoint| {
            endpoint.id == source.endpoint
                && endpoint.host == route.host
                && endpoint.owner == source.owner
        })
        && route.path == source.path
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub(super) enum OwnerResult {
    Unchecked,
    Accepted,
    Rejected,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub(super) enum PathResult {
    Unchecked,
    Matched,
    Miss,
}

impl OwnerResult {
    fn label(self) -> &'static str {
        match self {
            Self::Unchecked => "Owner unchecked",
            Self::Accepted => "Owner accepted",
            Self::Rejected => "Owner rejected",
        }
    }
}

impl PathResult {
    fn label(self) -> &'static str {
        match self {
            Self::Unchecked => "Resource unchecked",
            Self::Matched => "Exact resource confirmed",
            Self::Miss => "Resource miss",
        }
    }
}

fn decisions(
    endpoint: Option<&Endpoint>,
    source: &Source,
    path: &str,
) -> (OwnerResult, PathResult) {
    match endpoint {
        None => (OwnerResult::Unchecked, PathResult::Unchecked),
        Some(endpoint) if endpoint.owner != source.owner || endpoint.id != source.endpoint => {
            (OwnerResult::Rejected, PathResult::Unchecked)
        }
        Some(_) if path == source.path => (OwnerResult::Accepted, PathResult::Matched),
        Some(_) => (OwnerResult::Accepted, PathResult::Miss),
    }
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct Attempt {
    pub receipt: String,
    pub authority: String,
    pub raw_path: String,
    pub canonical_host: String,
    pub decoded_path: String,
    pub endpoint: Option<String>,
    pub transport: Option<u16>,
    pub owner_result: OwnerResult,
    pub path_result: PathResult,
    pub confirmation: Option<Route>,
}

impl Attempt {
    pub(super) fn rows(&self, label: &str, profile: Profile, report: &mut Report) {
        let row = report.row(
            label,
            [
                self.receipt.as_str(),
                profile.label(),
                self.endpoint.as_deref().unwrap_or("No virtual endpoint"),
                self.transport
                    .map_or("No transport acceptance", |_| "202 Accepted"),
                self.owner_result.label(),
                self.path_result.label(),
            ],
        );
        row.details = vec![format!("A-label · {}", self.canonical_host)];
        let authority = report.row("Authority", [&self.authority]);
        inspect_non_ascii(authority, &self.authority);
        authority.transfer = Some(super::super::TextTransfer {
            label: "Use authority",
            text: self.authority.clone(),
        });
        let path = report.row("Resource path", [&self.raw_path]);
        if self.raw_path != self.decoded_path {
            path.details = vec![format!("Decoded once · {}", self.decoded_path)];
        }
        inspect_non_ascii(path, &self.decoded_path);
        path.transfer = Some(super::super::TextTransfer {
            label: "Use path",
            text: self.raw_path.clone(),
        });
    }
}

impl Profile {
    pub(super) fn label(self) -> &'static str {
        match self {
            Self::Transitional => "transitional (historical)",
            Self::Nontransitional => "nontransitional",
        }
    }
}

pub(super) fn attempt(
    archive: &Archive,
    source: &Source,
    authority: &str,
    raw_path: &str,
    profile: Profile,
) -> Result<Attempt, EngineError> {
    let forbidden = |text: &str| {
        text.chars().any(|c| c.is_whitespace() || c.is_control()) || text.contains(['?', '#', '\\'])
    };
    if forbidden(authority) || authority.contains(['/', '@']) {
        return Err(bad_input(
            "Enter only a DNS host and optional HTTPS default port.",
            1,
        ));
    }
    let parsed_host = dns_host(authority).map_err(|reason| bad_input(reason, 1))?;
    let input = match profile {
        Profile::Transitional => transitional(&parsed_host),
        Profile::Nontransitional => parsed_host,
    };
    let host =
        ascii(&input).map_err(|_| bad_input("The authority failed IDNA label validation.", 1))?;
    if unicode_round_trip(&host).is_none() {
        return Err(bad_input(
            "The authority does not round-trip as an IDNA host.",
            1,
        ));
    }
    if !raw_path.starts_with('/') || forbidden(raw_path) {
        return Err(bad_input(
            "Enter a slash-rooted resource path without a query or fragment.",
            2,
        ));
    }
    let path = resource_path(raw_path).map_err(|reason| bad_input(reason, 2))?;
    let endpoint = archive
        .endpoints
        .iter()
        .find(|endpoint| endpoint.host == host);
    let (owner_result, path_result) = decisions(endpoint, source, &path);
    let confirmation = endpoint
        .filter(|_| path_result == PathResult::Matched)
        .map(|endpoint| Route {
            receipt: source.id.clone(),
            endpoint: endpoint.id.clone(),
            host: host.clone(),
            path: path.clone(),
            status: 202,
        });
    Ok(Attempt {
        receipt: source.id.clone(),
        authority: authority.into(),
        raw_path: raw_path.into(),
        canonical_host: host,
        decoded_path: path,
        endpoint: endpoint.map(|ep| ep.id.clone()),
        transport: endpoint.map(|_| 202),
        owner_result,
        path_result,
        confirmation,
    })
}

fn unicode_round_trip(host: &str) -> Option<String> {
    let (unicode, valid) =
        Uts46::new().to_unicode(host.as_bytes(), AsciiDenyList::STD3, Hyphens::Check);
    (valid.is_ok() && ascii(&unicode).is_ok_and(|round_trip| round_trip == host))
        .then(|| unicode.into_owned())
}

pub(super) fn delivery_trace(
    archive: &Archive,
    receipt: &str,
    url: &str,
    profile: Profile,
    report: &mut Report,
) -> Result<(), EngineError> {
    let route = resolve(archive, receipt, url, profile, report);
    let source = archive.sources.iter().find(|source| source.id == receipt);
    let results = route
        .as_ref()
        .zip(source)
        .map(|(route, source)| {
            let endpoint = archive
                .endpoints
                .iter()
                .find(|endpoint| endpoint.id == route.endpoint);
            decisions(endpoint, source, &route.path)
        })
        .unwrap_or((OwnerResult::Unchecked, PathResult::Unchecked));
    report.row(
        "Trial checks",
        [results.0.label(), results.1.label(), "Read-only trace"],
    );
    report.check("route-authorized", results.1 == PathResult::Matched);
    Ok(())
}

pub(super) fn resolve(
    archive: &Archive,
    receipt: &str,
    url: &str,
    profile: Profile,
    report: &mut Report,
) -> Option<Route> {
    let (authority, host, path) = match parse(url) {
        Ok(parsed) => parsed,
        Err(reason) => {
            report.row("URL rejected", [reason]);
            return None;
        }
    };
    report.row("Authority", [authority]);
    inspect_non_ascii(report.row("Parsed host", [&host]), &host);
    report.row("Raw path", [path]);
    let path = match resource_path(path) {
        Ok(value) => value,
        Err(reason) => {
            report.row("Path rejected", [reason]);
            return None;
        }
    };
    inspect_non_ascii(report.row("Resource path", [&path]), &path);
    let input = match profile {
        Profile::Nontransitional => host,
        Profile::Transitional => transitional(&host),
    };
    report.row(
        "Host profile",
        [
            PROFILE,
            if profile == Profile::Transitional {
                "transitional (historical)"
            } else {
                "nontransitional"
            },
        ],
    );
    let mapper = Uts46Mapper::new();
    let mapped: String = mapper.map_normalize(input.chars()).collect();
    report.row("Mapped host", [&mapped]);
    let Ok(host) = ascii(&input) else {
        report.row("IDNA rejected", [if mapped.contains(['\u{200C}', '\u{200D}']) {
            "Label validation failed. Joiners require a valid ContextJ sequence."
        } else if mapped.split('.').any(|label| label.starts_with("xn--")) {
            "A-label validation failed. Check Punycode, round-trip, and label rules."
        } else {
            "Label validation failed. Check empty labels, hyphens, disallowed scalars, Bidi and DNS length."
        }]);
        return None;
    };
    let Some(unicode) = unicode_round_trip(&host) else {
        report.row(
            "A-label rejected",
            ["The Unicode form does not round-trip."],
        );
        return None;
    };
    let unicode_row = report.row("Unicode host", [&unicode]);
    if unicode != mapped {
        inspect_non_ascii(unicode_row, &unicode);
    }
    report.row("A-label", [&host]);
    let Some(endpoint) = archive
        .endpoints
        .iter()
        .find(|endpoint| endpoint.host == host)
    else {
        report.row("Registry", ["No virtual endpoint for this A-label."]);
        return None;
    };
    let route = Route {
        receipt: receipt.into(),
        endpoint: endpoint.id.clone(),
        host,
        path,
        status: 202,
    };
    report.row("Virtual transport", [&endpoint.id, "202 Accepted"]);
    match archive.sources.iter().find(|source| source.id == receipt) {
        Some(source) if authorized(archive, source, &route) => {
            report.row(
                "Authorization",
                [&source.id, &source.owner, "endpoint and resource match"],
            );
        }
        Some(source) if route.endpoint != source.endpoint => {
            report.row(
                "Authorization",
                [&source.id, "endpoint is assigned to a different owner"],
            );
        }
        Some(source) => {
            report.row(
                "Authorization",
                [&source.id, "resource path differs from its receipt binding"],
            );
        }
        None => {
            report.row("Authorization", [receipt, "unknown source receipt"]);
        }
    }
    Some(route)
}

#[cfg(test)]
mod tests {
    use super::*;

    // UTS #46 Table 1 and §5. These expected A-labels come from the standard.
    #[test]
    fn uts46_reference_vectors() {
        for (host, legacy, current) in [
            ("faß.de", "fass.de", "xn--fa-hia.de"),
            ("faẞ.de", "fass.de", "xn--fa-hia.de"),
            ("βόλος.com", "xn--nxasmq6b.com", "xn--nxasmm1c.com"),
            ("ශ්‍රී.com", "xn--10cl1a0b.com", "xn--10cl1a0b660p.com"),
            (
                "نامه‌ای.com",
                "xn--mgba3gch31f.com",
                "xn--mgba3gch31f060k.com",
            ),
            ("faß。de", "fass.de", "xn--fa-hia.de"),
            ("faß．de", "fass.de", "xn--fa-hia.de"),
            ("faß｡de", "fass.de", "xn--fa-hia.de"),
            ("xn--fa-hia.de", "xn--fa-hia.de", "xn--fa-hia.de"),
        ] {
            assert_eq!(ascii(&transitional(host)).unwrap(), legacy);
            assert_eq!(ascii(host).unwrap(), current);
        }
        assert_eq!(ascii(&transitional("a\u{200d}b.test")).unwrap(), "ab.test");
        for host in [
            "xn--.test",
            "a\u{200d}b.test",
            "a\u{200c}b.test",
            "a..test",
            "a_b.test",
        ] {
            assert!(ascii(host).is_err(), "{host}");
        }
    }
}
