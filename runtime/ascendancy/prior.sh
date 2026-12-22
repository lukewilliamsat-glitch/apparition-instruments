set -eu
for f in number admin legacy resolve validate quote overseer_delivery_options overseer_delivery_admin_read overseer_delivery_admin_preview overseer_delivery_admin_write save_stripe_order_contact public-coronation122b_checkout public-create_guest_kit_order; do
 cat "runtime/ascendancy/prior/$f.sql";printf ';\n'
done
cat <<'EOF'
revoke all on function public.coronation122b_checkout(jsonb,text,bigint),public.create_guest_kit_order(jsonb) from public,anon,authenticated;
grant execute on function public.coronation122b_checkout(jsonb,text,bigint),public.create_guest_kit_order(jsonb) to service_role;
revoke all on function public.overseer_delivery_admin_read(),public.overseer_delivery_admin_write(integer,text,jsonb),public.overseer_delivery_admin_preview(jsonb,bigint,jsonb) from public,anon;
grant execute on function public.overseer_delivery_admin_read(),public.overseer_delivery_admin_write(integer,text,jsonb),public.overseer_delivery_admin_preview(jsonb,bigint,jsonb) to authenticated;
EOF
