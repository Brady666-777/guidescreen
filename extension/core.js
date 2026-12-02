export function validatePlan(plan, snapshot) {
  if (!plan || typeof plan.summary !== 'string' || !Array.isArray(plan.options) || plan.options.length > 8)
    throw new Error('Invalid AI response format. Analyze again.');
  const ids = new Set(snapshot.elements.map(e => e.id));
  const seen = new Set();
  const options = plan.options.map(option => {
    if (!option || !ids.has(option.targetId) || seen.has(option.targetId) || typeof option.reason !== 'string')
      throw new Error('AI targets are missing or duplicated. No action taken.');
    seen.add(option.targetId);
    return {targetId: option.targetId, reason: option.reason.slice(0, 700),...(typeof option.label==='string' && option.label.trim()?{label:option.label.trim().slice(0,160)}:{})};
  });
  return {summary: plan.summary.slice(0, 2000), options};
}
export function demoPlan(goal, snapshot) {
  const words = goal.toLowerCase().split(/[\s，。,.]+/).filter(Boolean);
  const aliases = [['上传','upload','assignment'],['设置','settings'],['搜索','search'],['提交','submit']];
  for (const group of aliases) if (group.some(w => goal.toLowerCase().includes(w))) words.push(...group);
  const ranked = snapshot.elements.filter(e => !e.disabled).map(e => ({e, score: words.reduce((s,w) => s + (e.name.toLowerCase().includes(w) ? 1 : 0),0)})).sort((a,b) => b.score-a.score);
  return {summary: `Local demo (not AI): ${snapshot.title}. Found ${snapshot.elements.length} controls or headings.`,
    options: ranked.slice(0,6).map(({e,score}) => ({targetId:e.id,reason:score ? 'This label matches your goal. Check it before acting.' : 'No clear match. Explore these page targets.'}))};
}
export function compareSnapshots(before, after) {
  if (!before) return 'Current page read.';
  if (before.url !== after.url) return 'Page address changed. Check the new page; this does not confirm task completion.';
  const states = snapshot => JSON.stringify(snapshot.elements.map(e => [e.name,e.disabled,e.checked,e.expanded]));
  if (before.text !== after.text || states(before) !== states(after)) return 'Page content or control state changed. Check the result.';
  if (before.focus?.id !== after.focus?.id) return 'Keyboard focus changed. No other page change observed.';
  return 'No clear change observed. The page may still be loading or need manual input.';
}
const isFieldElement = e => e.kind !== 'content' && (!!e.textInput || !!e.dropdown);
const isActionControlElement = e => e.kind !== 'content' && !e.textInput && !e.dropdown && (
  ['button','a','summary'].includes(e.tag) ||
  ['button','link','option','checkbox','radio','switch'].includes(e.role) ||
  (e.tag === 'input' && ['submit','button','image','checkbox','radio'].includes(e.type))
);
const isControlElement = e => isActionControlElement(e) || isFieldElement(e);
const isLinkElement = e => e.tag === 'a' || e.role === 'link';
const isTimeOnly = text => /^\d{1,2}:\d{2}(?::\d{2})?$/.test(text);
const isGenericControl = text => /^(?:unnamed control|now playing|watch later|add to queue|action menu|more actions|more options|more|menu|close|skip|play|pause|share|save|save item|add to list|compare|quick view|quick look|sponsored|learn more)$/i.test(text);
function normalizeHref(href) {
  if (!href) return '';
  try { const u = new URL(href); u.hash = ''; return u.toString(); } catch { return String(href).split('#')[0]; }
}
function itemLabelScore(e) {
  const n = String(e.name || '').trim();
  if (!n || n === 'Unnamed control') return -100;
  let score = Math.min(n.length, 80);
  if (isTimeOnly(n)) score -= 80;
  if (isGenericControl(n)) score -= 50;
  if (e.inHeading) score += 40;
  return score;
}
function dedupeMainItems(list) {
  const bestByHref = new Map();
  const nonLinkCounts = new Map();
  for (const e of list) {
    if (isLinkElement(e) && e.href) {
      const key = normalizeHref(e.href);
      const prev = bestByHref.get(key);
      if (!prev || itemLabelScore(e) > itemLabelScore(prev)) bestByHref.set(key, e);
    } else {
      const key = `${e.role}:${String(e.name || '').trim().toLowerCase()}`;
      nonLinkCounts.set(key, (nonLinkCounts.get(key) || 0) + 1);
    }
  }
  const hasRealLabels = list.some(e => !isTimeOnly(String(e.name || '').trim()) && !isGenericControl(String(e.name || '').trim()));
  const seenHref = new Set();
  const seenNonLink = new Set();
  const result = [];
  for (const e of list) {
    if (isLinkElement(e) && e.href) {
      const key = normalizeHref(e.href);
      if (seenHref.has(key)) continue;
      seenHref.add(key);
      const best = bestByHref.get(key);
      const label = String(best.name || '').trim();
      if (hasRealLabels && isTimeOnly(label)) continue;
      result.push(best);
    } else {
      const label = String(e.name || '').trim();
      const key = `${e.role}:${label.toLowerCase()}`;
      if (hasRealLabels && isGenericControl(label) && (nonLinkCounts.get(key) || 0) >= 2) continue;
      if (seenNonLink.has(key)) continue;
      seenNonLink.add(key);
      result.push(e);
    }
  }
  return result;
}
export function selectPageControls(snapshot, {view='items', query=''}={}) {
  const controls = (snapshot?.elements || []).filter(isControlElement);
  const actions = controls.filter(isActionControlElement);
  const fields = controls.filter(isFieldElement);
  const filters = dedupeMainItems(controls.filter(e => e.inFilter && !e.disabled && !e.readOnly && e.name && e.name !== 'Unnamed control'));
  const filterCount = filters.length;
  const q = String(query || '').trim().toLowerCase();
  if (q) {
    return {
      scope: 'Searching all detected controls',
      matches: controls.filter(e => String(e.name || '').toLowerCase().includes(q)),
      filterCount
    };
  }
  if (view === 'items') {
    const enabledNamed = controls.filter(e => !e.disabled && !e.readOnly && e.name && e.name !== 'Unnamed control');
    if (snapshot?.controlScope) {
      return {
        scope: 'Current dialog: ' + snapshot.controlScope.label,
        matches: dedupeMainItems(enabledNamed.filter(e => e.dialogId === snapshot.controlScope.id)),
        filterCount
      };
    }
    const nonNav = enabledNamed.filter(e => !e.inNav);
    const nonFilter = nonNav.filter(e => !e.inFilter);
    const mainNoFilter = nonFilter.filter(e => e.inMain);
    const mainOnly = nonNav.filter(e => e.inMain);
    const base = mainNoFilter.length
      ? mainNoFilter
      : (nonFilter.length ? nonFilter : (mainOnly.length ? mainOnly : (nonNav.length ? nonNav : enabledNamed)));
    return {
      scope: 'Main content links & items',
      matches: dedupeMainItems(base),
      filterCount
    };
  }
  if (view === 'filters') return {scope: 'Filters & sort', matches: filters, filterCount};
  if (view === 'fields') return {scope: 'Text fields & dropdowns', matches: fields, filterCount};
  if (view === 'suggested') {
    let pool = actions.filter(e => !e.disabled && e.name !== 'Unnamed control' && !isLinkElement(e));
    if (snapshot?.controlScope) {
      return {
        scope: 'Current dialog: ' + snapshot.controlScope.label,
        matches: pool.filter(e => e.dialogId === snapshot.controlScope.id),
        filterCount
      };
    }
    return {scope: 'Main page buttons', matches: pool, filterCount};
  }
  if (view === 'buttons') return {scope: 'All page buttons', matches: actions.filter(e => !isLinkElement(e)), filterCount};
  if (view === 'links') return {scope: 'Page links', matches: actions.filter(isLinkElement), filterCount};
  return {scope: 'All detected controls', matches: controls, filterCount};
}
