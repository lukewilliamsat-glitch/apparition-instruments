// Use the validated detail already on screen. Metadata must never block purchase.
function publishOffer(doc,item,title,description){
 const root=doc.getElementById('product-detail');
 const link=doc.querySelector('link[rel="canonical"]');
 if(!root?.isConnected||root.hidden||!link||!doc.head)return;
 const url=link.href;
 if(url!=='https://apparitioninstruments.co.uk/products/'+productSlug(item.id)+'/')return;
 const value={'@context':'https://schema.org','@type':'Product',url,
  name:item.productTitle?.trim()||item.name,description:description.slice(0,300),
  offers:{'@type':'Offer',url,priceCurrency:'GBP',price:(item.price/100).toFixed(2),
   availability:'https://schema.org/'+(item.stock>0?'InStock':'OutOfStock')}};
 if(item.sku?.trim())value.sku=item.sku.trim();
 const img=doc.querySelector('meta[property="og:image"]')?.content;
 if(img===url+'image.png')value.image=img;
 const tag=doc.createElement('script');
 tag.id='catalogue-offer';tag.type='application/ld+json';
 tag.textContent=JSON.stringify(value).replaceAll('<','\\u003c');
 for(const [key,text] of [['title',title],['description',description.slice(0,160)],['url',url]]){
  const meta=doc.querySelector('meta[property="og:'+key+'"]');
  if(meta)meta.content=text;
 }
 doc.head.append(tag);
}
