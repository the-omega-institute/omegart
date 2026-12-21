use vstd::prelude::*;

verus! {

// Integer model of discovery(n). All intermediates fit exactly in a JS Number.
// The JS test also checks the live implementation against this decomposition.
pub fn address(n: u64) -> (out: (u64, u64))
    requires 1 <= n <= 999999,
    ensures
        out.0 < 4,
        out.0 == (n - 1) % 4,
        out.1 < 250000,
        out.1 == (134400 + ((n - 1) / 4) * 154337) % 250000,
        (n - 1) / 4 < 250000,
{
    let i = n - 1;
    (i % 4, (134400 + i / 4 * 154337) % 250000)
}

pub fn advance(n: u64) -> (out: u64)
    requires n <= 999999,
    ensures
        1 <= out <= 999999,
        n < 999999 ==> out == n + 1,
        n == 999999 ==> out == 1,
{
    n % 999999 + 1
}

} // verus!

// Checksum dep-info binds this model to the gallery and both acceptance paths.
// DOM, floating point projection, rendering and JS execution remain external.
#[verifier::external]
pub fn inputs() -> [&'static [u8]; 8] {
    [
        include_bytes!("../../static/art/catalog.js"),
        include_bytes!("../../static/art/discover.js"),
        include_bytes!("../../static/art/gallery.js"),
        include_bytes!("../../static/art/geometry.js"),
        include_bytes!("../../static/art/live.js"),
        include_bytes!("../../static/art/stage.js"),
        include_bytes!("acceptance.mjs"),
        include_bytes!("geometry.test.mjs"),
    ]
}
