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
