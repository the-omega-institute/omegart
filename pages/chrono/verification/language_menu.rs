use vstd::prelude::*;

verus! {

/// The renderer hides the menu for zero or one choice and marks the current choice when visible.
pub fn language_choice(count: usize, is_current: bool) -> (choice: Option<bool>)
    ensures
        choice.is_some() == (count >= 2),
        choice matches Some(current) ==> current == is_current,
{
    if count > 1 { Some(is_current) } else { None }
}

} // verus!

// The native check records these bytes in the Verus dep-info alongside the decision.
#[verifier::external]
pub fn renderer_inputs() -> (&'static [u8], &'static [u8]) {
    (
        include_bytes!("../project_pages.py"),
        include_bytes!("test_language_menu.py"),
    )
}
