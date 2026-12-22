"""Apply only the delivery and fulfilment presentation changes over sealed release 10."""
from pathlib import Path
root=Path('static')
here=Path(__file__).parent
def patch(path,a,b):
 p=root/path;s=p.read_text()
 assert s.count(a)==1,(path,a)
 p.write_text(s.replace(a,b))
for name in ['index.html','delivery.mjs','delivery.css']:
 (root/'admin/delivery'/name).write_bytes((here/'delivery'/name).read_bytes())
# Keep the immutable historical order service visible in both overview and fulfilment.
# Import the same repository singleton from the gate and application.
patch('backend/order-data.mjs','delivery:row.delivery||{},dispatchDetails:', 'delivery:row.delivery||{},deliveryService:row.delivery_service||null,dispatchDetails:')
patch('admin/orders/view.mjs',"el('h3','Delivery address'));","el('h3','Delivery address'));\n if(record.deliveryService?.name)customer.append(definition([['Delivery service',record.deliveryService.name]]));")
patch('visual/orders.mjs',"fulfil.prepend(node('h3',labels[2]||'Fulfilment'));","""if(order.deliveryService?.name){const service=node('section',null,'vc-brief');service.append(node('h3','Delivery service'),node('strong',order.deliveryService.name),node('p',order.deliveryService.description||''));fulfil.prepend(service);}
 fulfil.prepend(node('h3',labels[2]||'Fulfilment'));""")
patch('admin/orders/app.mjs',"/visual/orders.mjs?v=vc1","/visual/orders.mjs?v=ascendancy1")
patch('admin/orders/app.mjs',"./view.mjs?build=sentinel77a-c1","./view.mjs?build=ascendancy1")
# Only the Orders route needs the new singleton. Preserve invoice and other
# admin gates, including cached pages; derive the scoped gate from the same source.
gate=(root/'admin/admin-gate.mjs').read_text()
assert gate.count('order-data.mjs?build=sentinel77a-c1')==1
(root/'admin/orders-admin-gate.mjs').write_text(gate.replace('order-data.mjs?build=sentinel77a-c1','order-data.mjs?build=ascendancy1'))
patch('admin/orders/app.mjs','order-data.mjs?build=sentinel77a-c1','order-data.mjs?build=ascendancy1')
patch('admin/orders/index.html','admin-gate.mjs?build=nocturne89-nexus','orders-admin-gate.mjs?build=ascendancy1')
patch('admin/orders/index.html','data-admin-entry="./app.mjs?build=vc1','data-admin-entry="./app.mjs?build=ascendancy1')
# The detail-wide brass link rule was also colouring text on gold buttons.
# Match the two affected navigation actions; leave subdued secondary buttons alone.
patch('admin/orders/index.html','/visual/orders.css?v=vc1','/visual/orders.css?v=ascendancy1')
p=root/'visual/orders.css'
p.write_text(p.read_text()+'''\n/* Gold workshop actions require dark ink even when hovered or visited. */
#order-detail a.button:is([href*="/admin/artificer/"],[href*="/admin/quartermaster/"]){background:#cbb780;color:#16140f;border-color:#cbb780}
#order-detail a.button:is([href*="/admin/artificer/"],[href*="/admin/quartermaster/"]):hover{background:#e2cc93;color:#16140f;border-color:#e2cc93}
''')
