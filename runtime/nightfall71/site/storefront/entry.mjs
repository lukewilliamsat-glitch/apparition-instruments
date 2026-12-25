import {startStorefront} from './startup.mjs?build=b396ec59d317b58ed1c9cd94f8f65620cd50a04c';
// Closed route map: no user-controlled module URL and no extra catalogue read.
const routes=[
 ['components','component-status',()=>import('../components/components.mjs?build=completion-1')],
 ['product','product-status',()=>import('../products/app.mjs?build=asc-d06df0cf305524')],
 ['basket','basket-content',()=>import('../basket/basket.mjs?build=nightfall-0645')],
 ['checkout','checkout-content',()=>import('../checkout/checkout.mjs?build=nightfall-0645')]
];
const selected=routes.find(([,id])=>document.getElementById(id));
if(selected)await startStorefront({document,route:selected[0],load:selected[2]});
