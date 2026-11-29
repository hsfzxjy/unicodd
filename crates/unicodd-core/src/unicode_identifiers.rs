include!(concat!(env!("OUT_DIR"), "/unicode_identifiers.rs"));

pub(crate) fn category(ranges: &[(u32, u32, &'static str)], scalar: char) -> &'static str {
    let point = scalar as u32;
    let index = ranges.partition_point(|range| range.1 < point);
    ranges
        .get(index)
        .filter(|range| range.0 <= point)
        .map_or("Cn", |range| range.2)
}
