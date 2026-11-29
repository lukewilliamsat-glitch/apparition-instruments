# PHANTASM 109 homepage recovery

The immediate full-site recovery deployment is `f461f242-b42e-430d-a1ac-d885f1f29fb4`. Source `00442cd8d377d8f80d53e0a92accf1f660efa508`. Earlier LEGACY recovery remains valid.

The build artifact privately retains the full previous static application as `phantasm109-homepage-recovery.zip` and the exact original homepage as `phantasm109-original-homepage.html`. The recovery ZIP SHA-256 is `a8fd9c48123e1a2ae6320661854942427c4cb8ddc0360db9e9235d595ee992ce`. This is the accepted 108 package, including original guitar imagery, styles and interactions. No recovery copy is published.

For a homepage-only restoration after subsequent releases, take the current static application, replace only `section#ph-home` and its adjacent noscript fallback with the original `section.hero` from the recovery homepage. Remove the two homepage-specific stylesheet/module tags referencing `/assets/phantasm-home109/`. All previous shared styles, guitar assets and scripts are preserved in 109. Compare the retained sections and all other files against the current application, then use the protected static publisher with its current drift checks. Preserve subsequent unrelated changes and business data.

The adopted bundle and component assets live at `/assets/phantasm-home109/`. Standalone experiments in `/phantasm/` do not update that frozen adoption. Future adoption requires an explicit homepage release.
