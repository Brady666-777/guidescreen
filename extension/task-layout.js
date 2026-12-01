// Move the actual controls, so visual order and keyboard order stay together.
export function installTaskLayout(root=document){
  const $=id=>root.getElementById(id),main=root.querySelector('main');
  const section=id=>$(id).closest('section');
  const current=root.createElement('section');current.id='current-task';current.setAttribute('aria-labelledby','current-task-title');
  const heading=root.createElement('h2');heading.id='current-task-title';current.append(heading);
  const tools=root.createElement('details');tools.id='other-tools';
  const summary=root.createElement('summary');summary.textContent='Other tasks and tools';tools.append(summary);
  const help=root.createElement('details');help.id='help';const helpTitle=root.createElement('summary');helpTitle.textContent='Welcome and keyboard help';help.append(helpTitle);
  const groups={search:$('goal-form'),email:section('email-title'),fields:section('fields-title'),controls:section('page-controls-title')};
  groups.page=root.createElement('div');groups.page.append(section('summary-title'),section('choices-title'));
  const names={search:'Search or ask a question',email:'Email',fields:'Enter text on a webpage',controls:'Explore page controls',page:'Read this page'};
  const quick=root.createElement('div');quick.className='row';quick.id='quick-controls';
  quick.append($('open-commands'),$('pause-read'),$('stop-read'),$('stop'),$('return-page'));
  help.append(section('welcome-message'),section('shortcut-status'));
  $('setup').append(section('keep-focus'),section('auto-read'));
  for(const group of Object.values(groups))tools.append(group);
  main.querySelector('header').after(current,quick,tools,help);
  // Pending confirmation remains ahead of its source list.
  current.append($('search-proposal'),$('proposal'));
  let active;
  function activate(key){
    if(active===key)return;
    const focused=root.activeElement;
    const move=(parent,node)=>parent.append(node);
    if(active)move(tools,groups[active]);
    move(current,groups[key]);active=key;current.dataset.task=key;heading.textContent=names[key];
    if(focused && root.activeElement!==focused && focused.isConnected)focused.focus({preventScroll:true});
  }
  activate('search');
  root.addEventListener('click',event=>{
    const id=event.target.closest('button')?.id;
    const task={analyze:'page',refresh:'page','read-page-text':'page','prepare-search':'search','email-start':'email','email-compose':'email','email-inbox':'controls','list-fields':'fields','list-controls':'controls'}[id];
    if(task)activate(task);
  },true);
  $('goal-form').addEventListener('submit',()=>activate('page'),true);
  // Gmail's arrival prompt may appear without a button click.
  new MutationObserver(()=>{
    if(!$('email-work').hidden || !$('email-welcome').hidden)activate('email');
  }).observe(groups.email,{subtree:true,attributes:true,attributeFilter:['hidden']});
  return {activate};
}
