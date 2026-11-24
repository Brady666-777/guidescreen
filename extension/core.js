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
