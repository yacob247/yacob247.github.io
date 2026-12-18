(() => {
'use strict';
const $ = id => document.getElementById(id);
const safe = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = value => JSON.parse(JSON.stringify(value));
const defaults = {
  products: [
    {id:'p1',name:'Flat White',sku:'COF-001',category:'Coffee',price:4.5,stock:80,lowStock:10,active:true},
    {id:'p2',name:'Cappuccino',sku:'COF-002',category:'Coffee',price:5,stock:70,lowStock:10,active:true},
    {id:'p3',name:'Latte',sku:'COF-003',category:'Coffee',price:5,stock:60,lowStock:10,active:true},
    {id:'p4',name:'Long Black',sku:'COF-004',category:'Coffee',price:4,stock:50,lowStock:10,active:true},
    {id:'p5',name:'Iced Coffee',sku:'COF-005',category:'Coffee',price:6.5,stock:35,lowStock:10,active:true},
    {id:'p6',name:'Chocolate Muffin',sku:'BAK-001',category:'Bakery',price:4.2,stock:24,lowStock:5,active:true},
    {id:'p7',name:'Croissant',sku:'BAK-002',category:'Bakery',price:4.8,stock:18,lowStock:5,active:true},
    {id:'p8',name:'Bottled Water',sku:'DRK-001',category:'Drinks',price:3,stock:40,lowStock:8,active:true}
  ],
  sales: [], returns: [], cashMoves: [],
  settings: {storeName:'My Store',registerName:'Main register',operatorName:'Store administrator',businessName:'My Store',abn:'',address:'',email:'',receiptFooter:'Thank you for shopping with us.',currency:'AUD',taxLabel:'GST',taxRate:10},
  shift: {open:true,openedAt:new Date().toISOString(),openingFloat:200,closedAt:null,closingCash:null}
};
let state = loadState(), cart = [], activeCategory = 'All', currentReceipt = null, returnTarget = null;
function loadState() {
  try {
    const raw = localStorage.getItem('envizion-pos-state-v2');
    if (raw) {
      const saved = JSON.parse(raw);
      return Object.assign(clone(defaults), saved, {
        settings:Object.assign({},defaults.settings,saved.settings || {}),
        shift:Object.assign({},defaults.shift,saved.shift || {})
      });
    }
  } catch (error) { console.warn('ENVIZION POS local data could not be loaded.',error); }
  return clone(defaults);
}
function persist() {
  try {
    localStorage.setItem('envizion-pos-state-v2',JSON.stringify(state));
    const status = $('storage-status');
    if (status) status.textContent = 'Saved locally · ' + new Date().toLocaleTimeString('en-AU');
  } catch (error) {
    toast('Browser storage is full. Export a backup.');
    console.error(error);
  }
}
function money(value) {
  try { return new Intl.NumberFormat('en-AU',{style:'currency',currency:state.settings.currency || 'AUD'}).format(Number(value) || 0); }
  catch (error) { return '$' + (Number(value) || 0).toFixed(2); }
}
function dateTime(value) { return new Date(value).toLocaleString('en-AU',{dateStyle:'medium',timeStyle:'short'}); }
function toast(message) {
  const node = $('toast');
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove('show'),2600);
}
function openDialog(id) { $(id).showModal(); }
function closeDialog(id) { const node=$(id); if(node.open) node.close(); }
function cartSubtotal() { return cart.reduce((sum,line)=>sum+line.price*line.qty,0); }
function discountAmount() {
  const value=Math.max(0,Number($('discount-value').value)||0), subtotal=cartSubtotal();
  return Math.min(subtotal,$('discount-type').value==='percent'?subtotal*Math.min(100,value)/100:value);
}
function cartTotal() { return Math.max(0,cartSubtotal()-discountAmount()); }
function cartTax() {
  const rate=Math.max(0,Number(state.settings.taxRate)||0)/100, net=cartTotal();
  return net-(net/(1+rate));
}
function cartCount() { return cart.reduce((sum,line)=>sum+line.qty,0); }
function saleNet(sale) { return Math.max(0,sale.total-(sale.refundedTotal||0)); }
function todaySales() { return state.sales.filter(sale=>new Date(sale.date).toDateString()===new Date().toDateString()&&sale.status!=='void'); }
function metric(title,value,note) {
  return '<div class="metric-card"><small>'+safe(title)+'</small><b>'+safe(value)+'</b><span>'+safe(note)+'</span></div>';
}
function navigate(page) {
  document.querySelectorAll('.nav[data-page]').forEach(node=>node.classList.toggle('active',node.dataset.page===page));
  document.querySelectorAll('.page').forEach(node=>node.classList.toggle('active',node.id===page+'-page'));
  const nav=document.querySelector('.nav[data-page="'+page+'"]');
  $('page-title').textContent=nav ? (nav.querySelectorAll('span')[1] || nav).textContent.trim() : page;
  const descriptions={dashboard:'Your store performance at a glance.',register:'Add items, apply discounts and record sales.',products:'Manage products, prices and inventory.',sales:'Review completed transactions and receipts.',returns:'Record returns against existing receipts.',cash:'Track drawer balances and cash movements.',registers:'Configure register details and shift operations.',reports:'Analyse sales, tender and product performance.',settings:'Configure your business and local POS data.'};
  $('page-description').textContent=descriptions[page] || '';
}
function renderCategories() {
  const categories=['All'].concat(Array.from(new Set(state.products.filter(p=>p.active!==false).map(p=>p.category||'General'))));
  $('category-chips').innerHTML=categories.map(c=>'<button class="chip '+(activeCategory===c?'active':'')+'" data-category="'+safe(c)+'">'+safe(c)+'</button>').join('');
}
function renderProductGrid() {
  const query=$('product-search').value.toLowerCase();
  const list=state.products.filter(p=>p.active!==false&&(activeCategory==='All'||p.category===activeCategory)&&[p.name,p.sku,p.category].some(v=>String(v||'').toLowerCase().includes(query)));
  $('product-grid').innerHTML=list.map(p=>'<button class="product-card" data-add="'+safe(p.id)+'" '+(p.stock<=0?'disabled':'')+'><span class="product-symbol">▧</span><b>'+safe(p.name)+'</b><small>'+safe(p.category)+' · '+p.stock+' left</small><strong>'+money(p.price)+'</strong></button>').join('');
  $('catalog-empty').hidden=list.length>0;
}
function addProduct(id) {
  if (!state.shift.open) return toast('Open a shift before starting sales.');
  const product=state.products.find(p=>p.id===id&&p.active!==false);
  if(!product) return;
  const line=cart.find(item=>item.id===id);
  if((line?line.qty:0)>=product.stock) return toast('Stock limit reached');
  if(line) line.qty+=1; else cart.push(Object.assign({},product,{qty:1}));
  renderCart();
}
function renderCart() {
  if(!cart.length) {
    $('cart-items').innerHTML='<div class="cart-empty"><span>▣</span><b>Your sale is empty</b><small>Select products to begin.</small></div>';
  } else {
    $('cart-items').innerHTML=cart.map(line=>'<div class="cart-line"><div><b>'+safe(line.name)+'</b><small>'+money(line.price)+' each</small><div class="quantity-controls"><button data-qty="'+safe(line.id)+'" data-delta="-1" aria-label="Decrease">−</button><span>'+line.qty+'</span><button data-qty="'+safe(line.id)+'" data-delta="1" aria-label="Increase">+</button></div></div><div class="cart-line-right"><strong>'+money(line.price*line.qty)+'</strong><button class="link-button danger-text" data-remove="'+safe(line.id)+'">Remove</button></div></div>').join('');
  }
  $('cart-count').textContent=cartCount()+' items';
  $('subtotal').textContent=money(cartSubtotal());
  $('discount-total').textContent='−'+money(discountAmount());
  $('tax-rate-label').textContent=Number(state.settings.taxRate).toFixed(2).replace(/\.00$/,'');
  $('tax-total').textContent=money(cartTax());
  $('total').textContent=money(cartTotal());
  $('checkout-total').textContent=money(cartTotal())+' →';
  $('checkout-btn').disabled=!cart.length||!state.shift.open;
}
function renderInventory() {
  const query=$('inventory-search').value.toLowerCase(), filter=$('inventory-filter').value;
  const list=state.products.filter(p=>[p.name,p.sku,p.category].some(v=>String(v||'').toLowerCase().includes(query))&&(filter==='all'||(filter==='active'&&p.active!==false)||(filter==='inactive'&&p.active===false)||(filter==='low'&&p.active!==false&&p.stock<=p.lowStock)));
  $('products-table').innerHTML=list.map(p=>'<tr><td><b>'+safe(p.name)+'</b></td><td>'+safe(p.sku||'—')+'</td><td>'+safe(p.category||'General')+'</td><td>'+money(p.price)+'</td><td>'+p.stock+'</td><td><span class="table-status '+(p.active===false?'neutral':p.stock<=p.lowStock?'warning':'')+'">'+(p.active===false?'Archived':p.stock<=p.lowStock?'Low stock':'In stock')+'</span></td><td><button class="link-button" data-edit-product="'+safe(p.id)+'">Edit</button> <button class="link-button" data-archive="'+safe(p.id)+'">'+(p.active===false?'Restore':'Archive')+'</button></td></tr>').join('')||'<tr><td colspan="7" class="empty-table">No products match this filter.</td></tr>';
}
function salesFiltered() {
  const query=$('sales-search').value.toLowerCase(), period=$('sales-period').value, now=Date.now();
  return state.sales.filter(sale=>{
    const matchesQuery=!query||[sale.id,sale.customer,sale.payment].some(v=>String(v||'').toLowerCase().includes(query));
    const age=now-new Date(sale.date).getTime();
    const matchesPeriod=period==='all'||(period==='today'?new Date(sale.date).toDateString()===new Date().toDateString():age<=Number(period)*86400000);
    return matchesQuery&&matchesPeriod;
  });
}
function renderSales() {
  const list=salesFiltered().slice().reverse();
  $('sales-table').innerHTML=list.map(sale=>'<tr><td><b>'+safe(sale.id)+'</b></td><td>'+dateTime(sale.date)+'</td><td>'+safe(sale.customer||'Walk-in')+'</td><td>'+sale.items.reduce((n,item)=>n+item.qty,0)+'</td><td><b>'+money(sale.total)+'</b></td><td>'+safe(sale.payment)+'</td><td><span class="table-status '+(sale.status==='refunded'?'warning':'')+'">'+safe(sale.status||'Completed')+'</span></td><td><button class="link-button" data-show-receipt="'+safe(sale.id)+'">Receipt</button> '+(sale.status!=='void'?'<button class="link-button" data-start-return="'+safe(sale.id)+'">Return</button>':'')+'</td></tr>').join('')||'<tr><td colspan="8" class="empty-table">No transactions recorded.</td></tr>';
}
function renderReturns() {
  const amount=state.returns.reduce((sum,item)=>sum+item.amount,0);
  $('returns-metrics').innerHTML=metric('Refunds recorded',money(amount),'Total return ledger')+metric('Return count',state.returns.length,'Recorded return cases')+metric('Items returned',state.returns.reduce((sum,item)=>sum+item.qty,0),'Units returned');
  $('returns-table').innerHTML=state.returns.slice().reverse().map(item=>'<tr><td><b>'+safe(item.id)+'</b></td><td>'+safe(item.saleId)+'</td><td>'+dateTime(item.date)+'</td><td>'+safe(item.itemName)+' × '+item.qty+'</td><td>'+money(item.amount)+'</td><td>'+safe(item.method)+'</td><td>'+safe(item.reason)+'</td></tr>').join('')||'<tr><td colspan="7" class="empty-table">No returns recorded.</td></tr>';
}
function tableSmall(list) {
  return '<table><thead><tr><th>RECEIPT</th><th>TIME</th><th>TOTAL</th><th>STATUS</th></tr></thead><tbody>'+list.map(sale=>'<tr><td><b>'+safe(sale.id)+'</b></td><td>'+new Date(sale.date).toLocaleTimeString('en-AU',{hour:'2-digit',minute:'2-digit'})+'</td><td>'+money(sale.total)+'</td><td>'+safe(sale.status||'Completed')+'</td></tr>').join('')+'</tbody></table>' || '<div class="empty-inline">No transactions yet.</div>';
}
function renderSalesChart() {
  const days=[];
  for(let i=6;i>=0;i--){const date=new Date();date.setDate(date.getDate()-i);days.push({label:date.toLocaleDateString('en-AU',{weekday:'short'}),date:date.toDateString(),value:state.sales.filter(sale=>new Date(sale.date).toDateString()===date.toDateString()).reduce((sum,sale)=>sum+saleNet(sale),0)});}
  const max=Math.max(1,...days.map(day=>day.value));
  $('sales-chart').innerHTML=days.map(day=>'<div class="chart-column"><span class="chart-value">'+(day.value?money(day.value):'')+'</span><div class="chart-track"><div class="chart-bar" style="height:'+Math.max(3,day.value/max*100)+'%"></div></div><small>'+day.label+'</small></div>').join('');
}
function renderDashboard() {
  const day=todaySales(), revenue=day.reduce((sum,sale)=>sum+saleNet(sale),0), units=day.reduce((sum,sale)=>sum+sale.items.reduce((n,item)=>n+item.qty,0),0);
  $('dashboard-metrics').innerHTML=metric("Today's sales",money(revenue),day.length+' completed transactions')+metric('Average sale',money(day.length?revenue/day.length:0),'Today')+metric('Items sold',units,'Units in completed sales')+metric('Products',state.products.filter(p=>p.active!==false).length,'Active catalogue');
  $('welcome-title').textContent='Welcome, '+(state.settings.operatorName||'operator');
  $('dashboard-recent').innerHTML=tableSmall(state.sales.slice(-5).reverse());
  const low=state.products.filter(p=>p.active!==false&&p.stock<=p.lowStock);
  $('dashboard-stock').innerHTML=low.slice(0,6).map(p=>'<div class="activity-row"><span class="activity-icon warn">!</span><span class="activity-name"><b>'+safe(p.name)+'</b><small>'+p.stock+' left · alert at '+p.lowStock+'</small></span><span class="activity-value">'+p.stock+' units</span></div>').join('')||'<div class="empty-inline">No stock alerts. All items are above their thresholds.</div>';
  renderSalesChart();
}
function periodSales(period) {
  const now=Date.now();
  return state.sales.filter(sale=>sale.status!=='void'&&(period==='all'||(period==='today'?new Date(sale.date).toDateString()===new Date().toDateString():now-new Date(sale.date).getTime()<=Number(period)*86400000)));
}
function renderReports() {
  const list=periodSales($('report-period').value), revenue=list.reduce((sum,sale)=>sum+saleNet(sale),0), units=list.reduce((sum,sale)=>sum+sale.items.reduce((n,item)=>n+item.qty,0),0);
  $('report-metrics').innerHTML=metric('Net sales',money(revenue),'Selected period')+metric('Transactions',list.length,'Completed sales')+metric('Average sale',money(list.length?revenue/list.length:0),'Average transaction')+metric('Units sold',units,'All recorded items');
  const tenders={}; list.forEach(sale=>tenders[sale.payment]=(tenders[sale.payment]||0)+saleNet(sale));
  $('payment-breakdown').innerHTML=Object.keys(tenders).map(key=>'<div class="activity-row"><span class="activity-name"><b>'+safe(key)+'</b><small>'+money(tenders[key])+' in sales</small></span><b>'+money(tenders[key])+'</b></div>').join('')||'<div class="empty-inline">No sales for this period.</div>';
  const top={}; list.forEach(sale=>sale.items.forEach(item=>top[item.name]=(top[item.name]||0)+item.qty));
  $('top-products').innerHTML=Object.keys(top).sort((a,b)=>top[b]-top[a]).slice(0,8).map(key=>'<div class="activity-row"><span class="activity-name"><b>'+safe(key)+'</b></span><b>'+top[key]+' sold</b></div>').join('')||'<div class="empty-inline">No product sales yet.</div>';
}
function expectedCash() {
  let amount=Number(state.shift.openingFloat)||0;
  state.sales.filter(sale=>sale.shiftId===state.shift.openedAt&&sale.payment==='Cash').forEach(sale=>amount+=sale.total);
  state.returns.filter(item=>item.shiftId===state.shift.openedAt&&item.method==='Cash').forEach(item=>amount-=item.amount);
  state.cashMoves.filter(move=>move.shiftId===state.shift.openedAt).forEach(move=>amount+=move.type==='in'?move.amount:-move.amount);
  return amount;
}
function renderCash() {
  const expected=expectedCash(), cashSales=state.sales.filter(sale=>sale.shiftId===state.shift.openedAt&&sale.payment==='Cash').reduce((sum,sale)=>sum+saleNet(sale),0), moves=state.cashMoves.filter(move=>move.shiftId===state.shift.openedAt);
  $('cash-metrics').innerHTML=metric('Opening float',money(state.shift.openingFloat),'At shift start')+metric('Cash sales',money(cashSales),'This shift')+metric('Cash movements',money(moves.reduce((sum,move)=>sum+move.amount,0)),'Recorded in / out')+metric('Expected drawer',money(expected),'Calculated local balance');
  $('cash-open-label').textContent=state.shift.open?'Drawer open':'Drawer closed';
  $('drawer-controls').innerHTML=state.shift.open?'<div class="drawer-status open"><b>● Register shift is open</b><small>Started '+dateTime(state.shift.openedAt)+'</small></div><button class="button light full-width" id="close-shift-cash">Close shift & count drawer</button>':'<div class="drawer-status closed"><b>○ Register shift is closed</b><small>Closed '+(state.shift.closedAt?dateTime(state.shift.closedAt):'—')+'</small><p>Last counted cash: '+money(state.shift.closingCash)+'</p></div><button class="button primary full-width" id="open-shift-cash">Open new shift</button>';
  const rows=[];
  state.sales.filter(sale=>sale.shiftId===state.shift.openedAt&&sale.payment==='Cash').forEach(sale=>rows.push({date:sale.date,type:'Sale',desc:sale.id,amount:sale.total,operator:state.settings.operatorName}));
  state.cashMoves.filter(move=>move.shiftId===state.shift.openedAt).forEach(move=>rows.push({date:move.date,type:move.type==='in'?'Cash in':'Cash out',desc:move.reason,amount:(move.type==='in'?1:-1)*move.amount,operator:move.operator}));
  $('cash-ledger').innerHTML=rows.sort((a,b)=>new Date(b.date)-new Date(a.date)).map(row=>'<tr><td>'+dateTime(row.date)+'</td><td>'+safe(row.type)+'</td><td>'+safe(row.desc)+'</td><td>'+money(row.amount)+'</td><td>'+safe(row.operator)+'</td></tr>').join('')||'<tr><td colspan="5" class="empty-table">No cash movements in this shift.</td></tr>';
}
function renderRegisters() {
  const settings=state.settings;
  $('store-name-input').value=settings.storeName;$('register-name-input').value=settings.registerName;$('operator-name-input').value=settings.operatorName;
  $('side-store-name').textContent=settings.storeName;$('side-register-name').textContent=settings.registerName;
  $('shift-status').innerHTML=state.shift.open?'<i></i> Shift open':'<i class="closed-dot"></i> Shift closed';
  $('register-state-pill').textContent=state.shift.open?'OPEN':'CLOSED';
  $('shift-controls').innerHTML=state.shift.open?'<button class="button light full-width" id="close-shift">Close current shift</button>':'<button class="button primary full-width" id="open-shift">Open new shift</button>';
  const shiftSales=state.sales.filter(sale=>sale.shiftId===state.shift.openedAt), cash=shiftSales.filter(sale=>sale.payment==='Cash').reduce((sum,sale)=>sum+saleNet(sale),0), card=shiftSales.filter(sale=>sale.payment==='Card').reduce((sum,sale)=>sum+saleNet(sale),0);
  $('shift-summary').innerHTML='<div class="summary-row"><span>Shift opened</span><b>'+dateTime(state.shift.openedAt)+'</b></div><div class="summary-row"><span>Opening float</span><b>'+money(state.shift.openingFloat)+'</b></div><div class="summary-row"><span>Transactions</span><b>'+shiftSales.length+'</b></div><div class="summary-row"><span>Cash sales</span><b>'+money(cash)+'</b></div><div class="summary-row"><span>Card sales</span><b>'+money(card)+'</b></div><div class="summary-row"><span>Expected drawer</span><b>'+money(expectedCash())+'</b></div>';
}
function renderSettings() {
  const settings=state.settings;
  [['business-name','businessName'],['business-abn','abn'],['business-address','address'],['business-email','email'],['receipt-footer','receiptFooter'],['currency-code','currency'],['tax-label','taxLabel'],['tax-rate','taxRate']].forEach(pair=>$(pair[0]).value=settings[pair[1]]);
  $('product-currency').textContent=settings.currency;
  $('storage-status').textContent='Local data saved · '+state.products.length+' products · '+state.sales.length+' sales';
}
function renderAll() {
  persist();renderCategories();renderProductGrid();renderCart();renderInventory();renderSales();renderReturns();renderDashboard();renderCash();renderRegisters();renderReports();renderSettings();
}
function completeSale(payment,received) {
  if(!cart.length)return toast('Add products before checkout.');
  for(const line of cart){const product=state.products.find(p=>p.id===line.id);if(!product||product.stock<line.qty)return toast('Stock changed. Check the basket and try again.');}
  const total=cartTotal(), sale={
    id:'POS-'+Date.now().toString().slice(-9),date:new Date().toISOString(),
    items:cart.map(line=>({id:line.id,name:line.name,sku:line.sku,price:line.price,qty:line.qty})),
    subtotal:cartSubtotal(),discount:discountAmount(),tax:cartTax(),total:total,payment:payment,
    received:Number(received)||total,change:Math.max(0,(Number(received)||total)-total),
    customer:$('customer-name').value.trim(),email:$('customer-email').value.trim(),
    status:'Completed',refundedTotal:0,shiftId:state.shift.openedAt
  };
  cart.forEach(line=>{const product=state.products.find(p=>p.id===line.id);product.stock-=line.qty;});
  state.sales.push(sale);currentReceipt=sale;cart=[];
  $('discount-value').value=0;$('customer-name').value='';$('customer-email').value='';
  persist();renderAll();closeDialog('payment-dialog');showReceipt(sale);toast('Sale recorded. Inventory updated.');
}
function updatePaymentUI() {
  const isCash=$('payment-method').value==='Cash';
  $('received-label').hidden=!isCash;$('external-payment-row').hidden=isCash;
  $('external-payment-confirm').checked=false;$('amount-received').value=cartTotal().toFixed(2);
  $('pay-total').textContent=money(cartTotal());$('change-due').textContent=money(0);
}
function showReceipt(sale) {
  currentReceipt=sale;const settings=state.settings;
  $('receipt-content').innerHTML='<div class="receipt-paper"><div class="receipt-brand">'+safe(settings.businessName||settings.storeName)+'</div><div class="receipt-meta">'+safe(settings.address||'')+'<br>'+(settings.abn?'ABN '+safe(settings.abn)+'<br>':'')+(settings.email?safe(settings.email)+'<br>':'')+'Receipt '+safe(sale.id)+'<br>'+dateTime(sale.date)+'</div><hr>'+sale.items.map(item=>'<div class="receipt-line"><span>'+safe(item.name)+' × '+item.qty+'<small>'+money(item.price)+' each</small></span><b>'+money(item.price*item.qty)+'</b></div>').join('')+'<hr><div class="receipt-line"><span>Subtotal</span><b>'+money(sale.subtotal)+'</b></div><div class="receipt-line"><span>Discount</span><b>−'+money(sale.discount)+'</b></div><div class="receipt-line"><span>'+safe(settings.taxLabel)+' included</span><b>'+money(sale.tax)+'</b></div><div class="receipt-line receipt-total"><span>TOTAL</span><b>'+money(sale.total)+'</b></div><div class="receipt-line"><span>Payment</span><b>'+safe(sale.payment)+'</b></div>'+(sale.payment==='Cash'?'<div class="receipt-line"><span>Received</span><b>'+money(sale.received)+'</b></div><div class="receipt-line"><span>Change</span><b>'+money(sale.change)+'</b></div>':'')+'<p class="receipt-thanks">'+safe(settings.receiptFooter||'Thank you for shopping with us.')+'</p></div>';
  openDialog('receipt-dialog');
}
function startReturn(saleId) {
  const sale=state.sales.find(item=>item.id===saleId);if(!sale)return;
  returnTarget=sale;$('return-sale-id').value=sale.id;$('return-receipt-id').value=sale.id;
  $('return-item').innerHTML=sale.items.map((item,index)=>{
    const already=state.returns.filter(ret=>ret.saleId===sale.id&&ret.itemId===item.id&&ret.itemName===item.name).reduce((sum,ret)=>sum+ret.qty,0);
    const remaining=item.qty-already;
    return '<option value="'+index+'" data-remaining="'+remaining+'" '+(remaining<=0?'disabled':'')+'>'+safe(item.name)+' · '+remaining+' returnable</option>';
  }).join('');
  $('return-qty').value=1;$('return-method').value='Cash';$('external-refund-confirm').checked=false;$('external-refund-row').hidden=true;
  updateReturnAmount();openDialog('return-dialog');
}
function updateReturnAmount() {
  if(!returnTarget)return;
  const item=returnTarget.items[Number($('return-item').value)], quantity=Math.max(1,Number($('return-qty').value)||1);
  $('return-amount').value=money(item?item.price*quantity:0);
}
function recordReturn(event) {
  event.preventDefault();if(!returnTarget)return;
  const item=returnTarget.items[Number($('return-item').value)], quantity=Math.floor(Number($('return-qty').value));
  if(!item)return toast('Choose a returnable item.');
  const remaining=item.qty-state.returns.filter(ret=>ret.saleId===returnTarget.id&&ret.itemId===item.id&&ret.itemName===item.name).reduce((sum,ret)=>sum+ret.qty,0);
  if(quantity<1||quantity>remaining)return toast('Quantity exceeds remaining returnable units.');
  const amount=item.price*quantity,method=$('return-method').value;
  if(method==='Card'&&!$('external-refund-confirm').checked)return toast('Confirm the card refund was completed externally.');
  const record={id:'RET-'+Date.now().toString().slice(-8),saleId:returnTarget.id,date:new Date().toISOString(),itemId:item.id,itemName:item.name,qty:quantity,amount:amount,method:method,reason:$('return-reason').value,shiftId:state.shift.openedAt};
  state.returns.push(record);returnTarget.refundedTotal=(returnTarget.refundedTotal||0)+amount;
  if(returnTarget.refundedTotal>=returnTarget.total)returnTarget.status='refunded';
  const product=state.products.find(p=>p.id===item.id);if(product)product.stock+=quantity;
  persist();renderAll();closeDialog('return-dialog');toast('Return recorded. Stock updated.');
}
function csv(rows) {
  return rows.map(row=>row.map(value=>'"'+String(value==null?'':value).replace(/"/g,'""')+'"').join(',')).join('\r\n');
}
function download(name,data,type) {
  const blob=new Blob([data],{type:type||'text/csv'}),url=URL.createObjectURL(blob),anchor=document.createElement('a');
  anchor.href=url;anchor.download=name;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportProducts() {
  download('envizion-inventory.csv',csv([['Name','SKU','Category','Price','Stock','Low Stock','Active'],...state.products.map(p=>[p.name,p.sku,p.category,p.price,p.stock,p.lowStock,p.active!==false])]));
}
function exportSales() {
  download('envizion-transactions.csv',csv([['Receipt','Date','Customer','Items','Subtotal','Discount','Tax','Total','Payment','Status'],...state.sales.map(s=>[s.id,s.date,s.customer,s.items.map(x=>x.name+' x'+x.qty).join('; '),s.subtotal,s.discount,s.tax,s.total,s.payment,s.status])]));
}
function exportReport() {
  download('envizion-pos-report.csv',csv([['Receipt','Date','Customer','Net Total','Payment'],...periodSales($('report-period').value).map(s=>[s.id,s.date,s.customer,saleNet(s),s.payment])]));
}
function backup() {
  download('envizion-pos-backup-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify({format:'envizion-pos-backup-v2',exportedAt:new Date().toISOString(),state:state},null,2),'application/json');
}
async function restore(file) {
  try {
    const backupData=JSON.parse(await file.text());
    if(backupData.format!=='envizion-pos-backup-v2'||!backupData.state||!Array.isArray(backupData.state.products)||!Array.isArray(backupData.state.sales))throw new Error('Not a valid ENVIZION POS backup.');
    if(!confirm('Restore this backup? Current products, sales and settings will be replaced.'))return;
    state=Object.assign(clone(defaults),backupData.state,{settings:Object.assign({},defaults.settings,backupData.state.settings||{}),shift:Object.assign({},defaults.shift,backupData.state.shift||{})});
    cart=[];renderAll();toast('Backup restored.');
  } catch(error) { toast('Restore failed: '+error.message); }
}
function closeShift() {
  if(cart.length)return toast('Complete or clear the current sale first.');
  const response=prompt('Count the cash drawer and enter the actual amount:',expectedCash().toFixed(2));
  if(response===null)return;
  const counted=Number(response);if(!Number.isFinite(counted)||counted<0)return toast('Enter a valid drawer count.');
  const difference=counted-expectedCash();
  state.shift.open=false;state.shift.closedAt=new Date().toISOString();state.shift.closingCash=counted;
  persist();renderAll();toast('Shift closed. Cash difference: '+money(difference));
}
function openShift() {
  const initial=state.shift.closingCash==null?200:state.shift.closingCash;
  const response=prompt('Enter opening cash float:',String(initial));
  if(response===null)return;
  const amount=Number(response);if(!Number.isFinite(amount)||amount<0)return toast('Enter a valid opening float.');
  state.shift={open:true,openedAt:new Date().toISOString(),openingFloat:amount,closedAt:null,closingCash:null};
  persist();renderAll();toast('New shift opened.');
}
function productModal(id) {
  $('product-form').reset();$('edit-product-id').value='';$('p-low-stock').value=5;$('product-currency').textContent=state.settings.currency;
  if(id) {
    const product=state.products.find(p=>p.id===id);if(!product)return;
    $('edit-product-id').value=id;$('p-name').value=product.name;$('p-sku').value=product.sku;$('p-category').value=product.category;
    $('p-price').value=product.price;$('p-stock').value=product.stock;$('p-low-stock').value=product.lowStock;
    $('product-modal-title').textContent='Edit product';
  } else $('product-modal-title').textContent='Add product';
  openDialog('product-dialog');
}
function saveProduct(event) {
  event.preventDefault();
  const id=$('edit-product-id').value,product={id:id||'p'+Date.now(),name:$('p-name').value.trim(),sku:$('p-sku').value.trim(),category:$('p-category').value.trim()||'General',price:Number($('p-price').value),stock:Math.floor(Number($('p-stock').value)),lowStock:Math.floor(Number($('p-low-stock').value)),active:true};
  if(!product.name||!Number.isFinite(product.price)||product.price<0||!Number.isFinite(product.stock)||product.stock<0||product.lowStock<0)return toast('Check the product fields.');
  if(id){const old=state.products.find(item=>item.id===id);product.active=old.active;state.products=state.products.map(item=>item.id===id?product:item);}
  else state.products.push(product);
  persist();renderAll();closeDialog('product-dialog');toast('Product saved.');
}
function emailReceipt() {
  if(!currentReceipt)return;
  const sale=currentReceipt,lines=sale.items.map(item=>item.name+' x'+item.qty+'  '+money(item.price*item.qty)).join('\n');
  const body=(state.settings.businessName||state.settings.storeName)+'\nReceipt '+sale.id+'\n'+dateTime(sale.date)+'\n\n'+lines+'\n\nTotal: '+money(sale.total)+'\nPayment: '+sale.payment+'\n\n'+state.settings.receiptFooter;
  const recipient=sale.email||state.settings.email;
  location.href='mailto:'+encodeURIComponent(recipient)+'?subject='+encodeURIComponent('Receipt '+sale.id)+'&body='+encodeURIComponent(body);
  toast('Opened your device email app.');
}
function bindEvents() {
  document.querySelectorAll('.nav[data-page]').forEach(button=>button.addEventListener('click',()=>navigate(button.dataset.page)));
  document.querySelectorAll('[data-go]').forEach(button=>button.addEventListener('click',()=>navigate(button.dataset.go)));
  $('product-search').addEventListener('input',renderProductGrid);
  $('clear-search').addEventListener('click',()=>{$('product-search').value='';renderProductGrid();});
  $('category-chips').addEventListener('click',event=>{const button=event.target.closest('[data-category]');if(button){activeCategory=button.dataset.category;renderCategories();renderProductGrid();}});
  $('product-grid').addEventListener('click',event=>{const button=event.target.closest('[data-add]');if(button)addProduct(button.dataset.add);});
  $('cart-items').addEventListener('click',event=>{
    const qtyButton=event.target.closest('[data-qty]'),removeButton=event.target.closest('[data-remove]');
    if(qtyButton){const line=cart.find(item=>item.id===qtyButton.dataset.qty);if(line){line.qty+=Number(qtyButton.dataset.delta);if(line.qty<=0)cart=cart.filter(item=>item.id!==line.id);const product=state.products.find(item=>item.id===line.id);if(product&&line.qty>product.stock){line.qty--;toast('Stock limit reached.');}renderCart();}}
    if(removeButton){cart=cart.filter(item=>item.id!==removeButton.dataset.remove);renderCart();}
  });
  $('clear-cart').addEventListener('click',()=>{if(cart.length&&confirm('Clear this sale?')){cart=[];renderCart();}});
  $('discount-value').addEventListener('input',renderCart);$('discount-type').addEventListener('change',renderCart);
  $('checkout-btn').addEventListener('click',()=>{updatePaymentUI();openDialog('payment-dialog');});
  $('payment-method').addEventListener('change',updatePaymentUI);
  $('amount-received').addEventListener('input',()=>$('change-due').textContent=money(Math.max(0,Number($('amount-received').value)-cartTotal())));
  $('payment-form').addEventListener('submit',event=>{
    event.preventDefault();const method=$('payment-method').value;
    if(method==='Card'&&!$('external-payment-confirm').checked)return toast('Confirm card payment was completed externally.');
    const received=method==='Cash'?Number($('amount-received').value):cartTotal();
    if(method==='Cash'&&received<cartTotal())return toast('Amount received is below the total.');
    completeSale(method,received);
  });
  $('add-product').addEventListener('click',()=>productModal());
  $('products-table').addEventListener('click',event=>{
    const edit=event.target.closest('[data-edit-product]'),archive=event.target.closest('[data-archive]');
    if(edit)productModal(edit.dataset.editProduct);
    if(archive){const product=state.products.find(item=>item.id===archive.dataset.archive);product.active=product.active===false;persist();renderAll();toast(product.active?'Product restored.':'Product archived.');}
  });
  $('product-form').addEventListener('submit',saveProduct);
  $('inventory-search').addEventListener('input',renderInventory);$('inventory-filter').addEventListener('change',renderInventory);
  $('sales-search').addEventListener('input',renderSales);$('sales-period').addEventListener('change',renderSales);
  $('sales-table').addEventListener('click',event=>{
    const receipt=event.target.closest('[data-show-receipt]'),ret=event.target.closest('[data-start-return]');
    if(receipt){const sale=state.sales.find(item=>item.id===receipt.dataset.showReceipt);if(sale)showReceipt(sale);}
    if(ret)startReturn(ret.dataset.startReturn);
  });
  $('return-item').addEventListener('change',updateReturnAmount);$('return-qty').addEventListener('input',updateReturnAmount);
  $('return-method').addEventListener('change',()=>{$('external-refund-row').hidden=$('return-method').value!=='Card';$('external-refund-confirm').checked=false;});
  $('return-form').addEventListener('submit',recordReturn);
  $('cash-movement-form').addEventListener('submit',event=>{
    event.preventDefault();const amount=Number($('cash-movement-amount').value),reason=$('cash-movement-reason').value.trim(),type=$('cash-movement-type').value;
    if(!state.shift.open)return toast('Open a shift to record cash movements.');
    if(!Number.isFinite(amount)||amount<=0||!reason)return toast('Enter a valid amount and reason.');
    if(type==='out'&&amount>expectedCash())return toast('Cash out exceeds the expected drawer balance.');
    state.cashMoves.push({id:'CASH-'+Date.now(),date:new Date().toISOString(),type:type,amount:amount,reason:reason,operator:state.settings.operatorName,shiftId:state.shift.openedAt});
    persist();renderAll();event.target.reset();toast('Cash movement recorded.');
  });
  $('drawer-controls').addEventListener('click',event=>{if(event.target.closest('#close-shift-cash'))closeShift();if(event.target.closest('#open-shift-cash'))openShift();});
  $('shift-controls').addEventListener('click',event=>{if(event.target.closest('#close-shift'))closeShift();if(event.target.closest('#open-shift'))openShift();});
  $('register-settings-form').addEventListener('submit',event=>{
    event.preventDefault();state.settings.storeName=$('store-name-input').value.trim();state.settings.registerName=$('register-name-input').value.trim();state.settings.operatorName=$('operator-name-input').value.trim();persist();renderAll();toast('Register details saved.');
  });
  $('business-settings-form').addEventListener('submit',event=>{
    event.preventDefault();Object.assign(state.settings,{businessName:$('business-name').value.trim(),abn:$('business-abn').value.trim(),address:$('business-address').value.trim(),email:$('business-email').value.trim(),receiptFooter:$('receipt-footer').value.trim()});persist();renderAll();toast('Business details saved.');
  });
  $('tax-settings-form').addEventListener('submit',event=>{
    event.preventDefault();const rate=Number($('tax-rate').value);if(!Number.isFinite(rate)||rate<0||rate>30)return toast('Enter a tax rate between 0 and 30 percent.');
    Object.assign(state.settings,{currency:$('currency-code').value,taxLabel:$('tax-label').value.trim(),taxRate:rate});persist();renderAll();toast('Tax settings saved.');
  });
  $('report-period').addEventListener('change',renderReports);
  $('export-products').addEventListener('click',exportProducts);$('export-sales').addEventListener('click',exportSales);$('export-report').addEventListener('click',exportReport);
  $('backup-data').addEventListener('click',backup);$('restore-data').addEventListener('click',()=>$('restore-file').click());
  $('restore-file').addEventListener('change',event=>{if(event.target.files[0])restore(event.target.files[0]);event.target.value='';});
  $('print-receipt').addEventListener('click',()=>window.print());$('close-receipt').addEventListener('click',()=>closeDialog('receipt-dialog'));$('email-receipt').addEventListener('click',emailReceipt);
  $('help-btn').addEventListener('click',()=>alert('ENVIZION POS — Stage 1\\n\\nWorking in this browser: product catalogue, stock control, cart, discounts, checkout records, receipts, transaction history, return ledger, cash movements, shift controls, reports and JSON/CSV backups.\\n\\nNot connected yet: shared cloud database, login and roles, payment gateway, terminal API, email service, fiscal printer, multi-store sync or server-side audit. Data is stored in this browser and is not a secure production database. Do not use it as the sole record for real business operations.'));
  document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>closeDialog(button.dataset.close)));
  document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();}));
}
bindEvents();
renderAll();
})();