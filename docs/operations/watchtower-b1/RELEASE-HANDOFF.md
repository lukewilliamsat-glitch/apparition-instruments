# WATCHTOWER B1 release handoff

Sealed application source 6286337cf5b15ecc8409156f5c1854251adabd07; acceptance 49272830653; artifact 16742263880 SHA256 feb3fda0db13d52f120fcf3712c3838e00137c2cea2e4491c377f6c3068cdc2d.
Pre-release canonical Pages 4d38376e-fccb-445c-ad33-963121dbd8fd, source 5ca971d4cb047b76dd1de7f6fa9fd1f6d7978d06; checkout Edge v30 and Marketplace Edge v21 unchanged.

Stage 1 records the required owner review; it installs nothing. Only after GitHub records owner approval and the gate succeeds, retrieve the exact accepted SQL, verify against sealed artifact and install via the established protected migration procedure. Read back the function definitions, privilege grants, RLS, new dependency checks and unchanged order/payment/inventory records; verify actual canonical baseline again. Do not fabricate an actor or classify any live orders. Stage 2 is triggered only by a separate watchtower-b1-backend-ready.json containing source, artifact, rollback, commercial_activation:false, backend_ready:true, approval_run and approval_head. The publication workflow checks approval and backend before Pages deployment.

Recovery: roll Pages back to 4d38376e-fccb-445c-ad33-963121dbd8fd if required. The additive classification schema has no effect on checkout or reporting; retain all classification/audit records if any have been entered. Do not drop or reverse the schema with live classifications or remove the stronger deletion guards casually. No commercial activation, stock or finance changes. ANCHOR separate; B2 fee attribution and financial separation not in scope.
