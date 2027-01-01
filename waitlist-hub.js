// Legacy cached Hub pages should open verified registration instead of collecting waitlist addresses.
const form=document.getElementById('gm-waitlist-form')
if(form){
 const a=document.createElement('a')
 a.textContent='Create free account'
 a.href='https://www.goldminetrading.store/?signup=private'
 a.className='link mint'
 const section=form.closest('section')||form
 section.replaceChildren(a)
 document.getElementById('gm-waitlist-banner')?.remove()
}

// Public campaign labels only. Signup owns opt-in. Never copy a raw query, fragment or click ID.
(function setSignupLinks(){
  const signup = 'https://www.goldminetrading.store/?signup=private';
  const links = document.querySelectorAll('a[href="' + signup + '"]');
  if (!links.length) return;
  function taggedURL() {
    try {
      if (location.origin !== 'https://hub.goldminetrading.store' ||
          !['/', '/index.html'].includes(location.pathname) || window.top !== window ||
          navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return signup;
      const now = Date.now();
      if (now < 1798736400000 || now >= 1801414800000) return signup;
      const query = new URLSearchParams(location.search);
      const fields = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
      if (fields.some(key => query.getAll(key).length !== 1)) return signup;
      const [source, medium, campaign, content] = fields.map(key => query.get(key));
      if (source !== 'instagram' && source !== 'tiktok') return signup;
      const paid = medium === 'paid_social';
      if (campaign === 'world_jan27') {
        if (!paid || content !== 'two_accounts') return signup;
      } else if (campaign === 'journal_jan27') {
        if (paid) {
          if (!['notes_original', 'guard_original', 'bell_original', 'trial_original'].includes(content) &&
              !(source === 'instagram' && content === 'journal_afterhours')) return signup;
        } else if (medium !== 'organic_social' ||
            !['notes_original', 'guard_original', 'bell_original', 'notes_snowflake', 'guard_snowflake',
              'bell_snowflake', 'trial_snowflake', 'server_snowflake', 'replay_snowflake'].includes(content)) return signup;
      } else return signup;
      const target = new URL(signup);
      for (const key of fields) target.searchParams.set(key, query.get(key));
      return target.href;
    } catch { return signup; }
  }
  function refresh() {
    const url = taggedURL();
    for (const link of links) {
      if (link.href !== url) {
        link.referrerPolicy = 'no-referrer';
        link.href = url;
      }
    }
  }
  refresh();
  window.addEventListener('pageshow', refresh);
  window.addEventListener('popstate', refresh);
})();
