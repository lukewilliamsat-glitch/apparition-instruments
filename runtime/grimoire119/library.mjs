const search=document.querySelector('#guide-search'),category=document.querySelector('#guide-category');
const cards=[...document.querySelectorAll('[data-category]')];
function filter(){
 const terms=search.value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
 for(const card of cards)card.hidden=Boolean(category.value&&card.dataset.category!==category.value)||
  terms.some(term=>!card.dataset.search.toLocaleLowerCase().includes(term));
 const count=cards.filter(card=>!card.hidden).length;
 document.querySelector('#guide-count').textContent=count+' guides';
 document.querySelector('#guide-empty').hidden=count>0;
}
search.addEventListener('input',filter);category.addEventListener('change',filter);filter();
