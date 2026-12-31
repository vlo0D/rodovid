import type { Warning } from '../core/checks';
import type { Status } from '../core/types';
import type { Dict } from './uk';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const ord = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const years = (n: number) => count(n, 'year', 'years');

export const en: Dict = {
  app: 'Rodovid',
  status: { confirmed: 'confirmed', family: 'told by family', candidate: 'not proven yet', hypothesis: 'a guess', rejected: 'not your relative' },
  statusWhy: {
    confirmed: 'There is a document you have checked', family: 'Told by relatives, no document yet', candidate: 'There is a record, but it is not clear yet if it is about this person',
    hypothesis: 'Only a guess, no document', rejected: 'You decided this is not your relative',
  },
  mark: { confirmed: '✓', family: '●', candidate: '○', hypothesis: '?', rejected: '×' },
  noName: 'Name unknown', noSurname: 'surname unknown', noGiven: 'first name unknown', noDates: 'dates unknown', you: 'You', and: ' and ',
  born: 'b.', died: 'd.', dead: { m: 'deceased', f: 'deceased', u: 'deceased' },

  julian: '(Old Style)',
  start: {
    title: 'Your family’s story',
    own: 'Start my tree', cont: 'Continue my tree', example: 'See an example',
    unreadable: { newer: 'Your tree was saved by a newer version. Reload the page: nothing is lost.', broken: 'The saved tree could not be read. We have not touched it. If you have a saved file, open it.', unavailable: 'The browser will not give access to the saved tree. Close other tabs that have it open and try again.' },
    file: 'Open a file', again: 'Start over',
    trial: 'Everything stays in your browser.',
    who: 'Who are you?', go: 'Start', mine: 'Family tree',
  },
  gate: {
    password: 'Family password', enter: 'Enter', wrong: 'This password does not match.', fail: 'This browser cannot open the tree. Try Chrome or Safari.',
    absent: 'If you are not here, pick your closest relative.', mine: 'Only you can see your changes.', send: 'Send changes', reset: 'Restore the original tree', resetSure: 'Your changes will be lost unless you have sent them.',
  },
  cloud: {
    enter: 'Sign in', google: 'Sign in with Google', noGoogle: 'Could not sign in with Google. Try again.', inApp: (copied) => `Google sign-in does not work inside a messenger. ${copied ? 'The link is copied: paste it into Safari or Chrome.' : 'Open this link in Safari or Chrome.'}`, create: 'Create an account', name: 'Your name', email: 'Email', password: 'Password', show: 'Show password', hide: 'Hide password', have: 'I already have an account', none: 'I do not have an account yet', leave: 'Sign out', fill: 'Fill in all the fields.',
    errors: { taken: 'This email already has an account. Sign in instead.', wrong: 'The email or password does not match.', weak: 'The password must be at least 8 characters long.', email: 'Check the email address.', closed: 'You are not allowed to do this.', many: 'Too many at once. Try again later.', net: 'Cannot reach the server. Try again.' },
    newTree: 'New tree', people: (n) => count(n, 'person', 'people'), move: 'Make my tree shared', moving: 'Moving…', badFile: 'This is not a family tree file, or it is damaged.',
    share: 'Share', shareTree: 'Share the tree', who: 'Who has access', link: 'Link for relatives', send: 'Send', copy: 'Copy', copied: 'Copied', letter: (s) => (s ? `Join our family tree “${s}”` : 'Join our family tree'), living: 'Allow only people you know: the tree has details of living people.', linkWhy: 'The tree opens only for people you allow.',
    linkOff: 'The link is off', linkOn: 'Turn on', linkSure: 'Turn off the link? Those who already have access will keep it. When you turn it on again, the link will be new.', linkStop: 'Turn off', rules: 'Access settings',
    asks: (s) => `${s} is asking for access`, asking: (n) => `Asking for access: ${n}`, admit: 'Allow', refuse: 'Decline', unsure: 'email not verified, ask the person', mail: 'Access by email', add: 'Add', mailWhy: 'The person signs in with Google, no request needed.', mailDone: 'Added. Now send them the link.', notYet: 'Not signed in yet', letBy: (s) => `access from ${s}`, remove: 'Remove access', removeSure: (s) => `Remove access? ${s} will no longer see the tree.`,
    right: 'Rights', roles: { owner: 'Owner', editor: 'Can edit', viewer: 'Can view' }, door: 'Who allows access', doors: { owner: 'Only me', editor: 'Everyone who can edit' }, newRight: 'New people', news: { viewer: 'Can view', editor: 'Can edit' },
    or: 'or', enterTo: 'Sign in to see the tree.', closedTo: 'To see the tree, ask for access.', ask: 'Ask for access', sent: 'Your request is sent. The tree will open here as soon as it is allowed.', refused: 'Your request was declined. You can ask again tomorrow.', off: 'This link no longer works. Ask for a new one.', mixed: 'This email has both a password and Google sign-in. We cannot tell whether the password is yours, so sign in with another email.', offOut: 'This link no longer works. If you already have access, sign in.',
    changed: (s) => `The tree was just changed: ${s}`, fresh: 'A relative just changed the tree.', closed: 'This tree does not exist, or you no longer have access to it.',
    drop: 'Delete the tree for everyone', dropSure: 'Delete the tree? It will disappear for everyone who has access. Only a saved copy can bring it back.', dropYes: 'Delete', quit: 'Leave the tree', quitSure: 'Leave the tree? To come back, you will have to ask for access again.', quitYes: 'Leave',
  },
  nav: { tree: 'Tree', materials: 'Records', finds: 'Finds', label: 'Sections', home: 'Home' },
  search: { label: 'Find a person', none: 'Nobody found. Try another spelling of the surname.' },
  bar: {
    example: 'Example', own: 'Start mine',
    memory: 'This browser will not keep changes after you close the tab.', failed: 'Could not save. Your changes are still here, keep the tab open.', retry: 'Try again', file: 'Download a copy',
    outside: 'The tree is updated: it was changed in another tab.', lost: (l) => `The tree was changed in another tab, so please make this change again: ${l}`,
  },
  tree: {
    me: 'Find me', mine: 'Back to my tree', from: (n) => `Tree from: ${n}`, allGens: 'All generations', shortGens: 'Generations', i: 'Me', fit: 'Fit to screen', tools: 'Tree', look: 'Tree view', family: 'Family', scheme: 'Ancestors', list: 'List', zoomIn: 'Zoom in', zoomOut: 'Zoom out', zoom: 'Zoom',
    undo: 'Undo', redo: 'Redo', history: 'Undo or redo a change', label: 'Family tree', path: 'Path to the person',
    hideAdd: 'Hide',
    gens: ['You', 'Parents', 'Grandparents', 'Great-grandparents', 'Great-great-grandparents'], gen: (n) => `${ord(n)} generation`, mineGen: 'Your generation', below: ['Children', 'Grandchildren', 'Great-grandchildren'], belowAll: 'Descendants',
    more: (n) => `${n} more`, moreWhy: (n) => `Show ${count(n, 'ancestor', 'ancestors')}`, less: 'Hide ancestors', addParents: '+ parents',
    of: (k, whose) => (whose ? `+ ${whose[0]!.toUpperCase()}${whose.slice(1)} ${k}` : `+ ${{ father: 'Father', mother: 'Mother', parent: 'Parent' }[k]}`),
    yours: { father: '+ Your father', mother: '+ Your mother', parent: '+ One of your parents' }, parents: 'Parents', repeat: 'also elsewhere in the tree', find: 'Record found', showHere: 'Show on the tree',
  },
  family: {
    brothers: (n) => count(n, 'brother', 'brothers'), sisters: (n) => count(n, 'sister', 'sisters'), sibs: (n) => count(n, 'sibling', 'siblings'),
    kids: (n) => count(n, 'child', 'children'), kidsOne: 'Children', husband: 'Husband', wife: 'Wife', partner: 'Partner', marriage: 'marriage',
    nth: ['First marriage', 'Second marriage', 'Third marriage', 'Fourth marriage', 'Fifth marriage', 'Sixth marriage'], nthAny: 'Another marriage', unknownMate: { m: 'mother unknown', f: 'father unknown', u: 'other parent unknown' },
    moreKids: (n) => `${n} more`,
    half: (h, s) => (h === 'parent' ? 'only one parent in common' : `half-${s === 'm' ? 'brother' : s === 'f' ? 'sister' : 'sibling'}, same ${h}`), parents: 'Parents', other: 'Adoptive parents', siblings: 'Brothers and sisters', family: 'marriage',
    empty: 'No relatives added yet.',
  },
  panel: {
    from: 'Tree from this person',
    label: 'About', about: 'About', family: 'Family', materials: 'Records', close: 'Close', back: 'Back to the previous person',
    add: '+ Add a relative', addWho: 'Who to add?', edit: 'Edit', remove: 'Delete', find: 'There is a record about this person', look: 'Take a look',
    gap: { birth: 'Date of birth', birthPlace: 'Place of birth', death: 'Date of death', doc: 'Photo or document' },
    versions: 'Another version', makeMain: 'Make it the main one', doc: 'Document', born: 'Birth', died: 'Death',
    also: 'Name in records', rethink: 'Change the decision', service: 'Service', note: 'Note', byYou: 'from your own words', told: 'from relatives or a document', added: (who, day) => (who ? `Added by ${who}, ${day}` : `Added by you, ${day}`), addMat: '+ Add a photo or document', confirmPerson: 'Is this your relative?', yes: 'Yes', no: 'No',
  },
  add: { father: 'Father', mother: 'Mother', parent: 'One of the parents', sibling: 'Brother or sister', spouse: 'Husband or wife', spouseMore: 'Another marriage', child: 'Child', childOf: { m: (n) => `Child, father ${n}`, f: (n) => `Child, mother ${n}`, u: (n) => `Child with ${n}` }, childAlone: (w) => `Child, ${w}` },
  form: {
    titles: { father: 'Father', mother: 'Mother', parent: 'One of the parents', sibling: 'Brother or sister', spouse: 'Husband or wife', child: 'Child', edit: 'Edit details' }, of: (what, whose) => (whose ? `${whose[0]!.toUpperCase()}${whose.slice(1)} ${what[0]!.toLowerCase()}${what.slice(1)}` : what),
    yours: { father: 'Your father', mother: 'Your mother', parent: 'One of your parents', sibling: 'Your brother or sister', spouse: 'Your husband or wife', child: 'Your child', edit: 'Edit details' },
    sex: 'Sex', sexes: { default: { f: 'Woman', m: 'Man', u: 'Not sure' }, sibling: { f: 'Sister', m: 'Brother', u: 'Not sure' }, child: { f: 'Daughter', m: 'Son', u: 'Not sure' }, spouse: { f: 'Wife', m: 'Husband', u: 'Partner' } },
    given: 'First name', patronymic: 'Patronymic', surname: 'Surname', maiden: 'Surname at birth', maidenF: 'Maiden name', birth: 'Date or year of birth', dateHint: 'dd.mm.yyyy', how: 'How exact the date is', hows: { exact: 'Exactly', about: 'About', before: 'Before', after: 'After', between: 'Between', words: 'Write in words' }, howWords: { about: 'about', before: 'before', after: 'after', between: 'between', and: 'and' }, death: 'Date or year of death',
    birthPlace: 'Place of birth', deathPlace: 'Place of death', living: 'Is this person living?', livingOpts: { yes: 'Yes', no: 'No', unknown: 'Not sure' },
    more: 'Places, source, note', origin: 'How do you know this?', note: 'Note', from: { own: 'I know it myself', told: 'From relatives or a document', guess: 'Just my guess' }, who: 'Who told you, or which document',
    understood: (d) => `Understood as: ${d}`, fullYear: (d) => `Write the full year, for example ${d}.`, noSuch: 'There is no such date. Check the day and the month.', asIs: 'We could not read this date. It will be saved exactly as you wrote it.', range: (a, b) => `${a}–${b}`, before: (y) => `no later than ${y}`, after: (y) => `no earlier than ${y}`,
    save: 'Save', cancel: 'Cancel', saveMore: 'Save and add another', close: 'Close', unknown: 'Name unknown', needName: 'Enter a first name or a surname. If you know neither, choose “Name unknown”.',
    similar: 'Someone similar is already on the tree:', itsThem: { m: 'That’s him', f: 'That’s her', u: 'Same person' }, again: (n) => (n === 1 ? 'This person is already on the tree. Add another one anyway?' : 'People like this are already on the tree. Add another one anyway?'), sure: 'Yes, add', back: 'Back', full: 'Both the father and the mother are already recorded. Change or delete one of them first.', loop: 'This would make the person their own ancestor. Check who you are adding to whom.',
    whichParents: 'Who are the parents?', bothParents: (a) => `The same: ${a}`, sharedOnly: { m: (a) => `Only the father in common: ${a}`, f: (a) => `Only the mother in common: ${a}`, u: (a) => `Only one parent in common: ${a}` }, otherParent: 'Who is the other parent?', otherNew: 'Someone else or not sure',
    adopt: (n) => `Children together: ${n}`, savedMore: (n) => `Added: ${n}. Who else?`, parentsUnknown: 'No parents yet. Once you add them, they will be shared by both.',
  },
  warn: (w: Warning): string => {
    switch (w.code) {
      case 'death-before-birth': return 'The date of death is earlier than the date of birth.';
      case 'very-old': return `That makes ${years(w.age)}. Check the dates.`;
      case 'parent-too-young': return `One of the parents was ${years(w.age)} old then. Check the dates.`;
      case 'parent-too-old': return `One of the parents was ${years(w.age)} old then. Check the dates.`;
      case 'born-after-parent-death': return 'The child was born after a parent’s death. Check the dates.';
      case 'born-in-future': return 'This date is still in the future.';
    }
  },
  done: {
    added: (n) => `Added: ${n}`, edited: (n) => `Edited: ${n}`, removed: (n) => `Deleted: ${n}`, undone: (l) => `Undid “${l}”`, redone: (l) => `Redid “${l}”`,
    same: 'Nothing has changed', accepted: (k, n) => `Accepted: ${en.finds.kinds[k as 'birth'].toLowerCase()}, ${n}`, rejected: (k, n) => `Declined: ${en.finds.kinds[k as 'birth'].toLowerCase()}, ${n}`, main: 'Main version changed', material: 'Record added', materialGone: 'Record deleted', status: (s, n) => `Marked: ${en.status[s as Status]}, ${n}`, rethink: 'You can decide again', saved: 'File saved', conflict: 'This has been changed since, so it cannot be undone.',
  },
  remove: {
    title: (n) => `Delete ${n}?`, with: 'This will also be gone:', facts: (n) => count(n, 'fact', 'facts'), mats: (n) => `links to ${count(n, 'record', 'records')}; the records themselves will stay`,
    orphans: (a) => `links to the children, who will be left without parents: ${a}`, nothing: 'Nothing else will change.', keeps: 'This person connects other relatives, so the card will stay as “Name unknown”.', gone: 'What we know about them will be gone:',
    lost: (n, who) => `these people will no longer be connected to you: ${who}${n > 0 ? ` and ${n} more` : ''}`, undo: 'You can undo the deletion.', yes: 'Delete', no: 'Keep',
  },
  finds: {
    title: 'Finds', empty: 'Records about your family will appear here', emptyWhy: 'Search does not work in the trial version yet.',
    example: 'See it in the example', prepared: 'Prepared in advance for the example.', whole: 'Open the whole record', why: 'Why we think so', means: 'This means',
    about: 'About', yes: 'Accept', no: 'Decline', unsure: 'Hard to read', yesDone: 'Accepted', noDone: 'Declined', which: 'The tree already has another date. Which is the main one?', fromRecord: (d) => `From the record: ${d}`, fromTree: (d) => `The earlier one: ${d}`,
    dontKnow: 'Not sure, keep both', stale: 'The tree has changed since then. Please check again.', count: (n) => count(n, 'find', 'finds'),
    kinds: { birth: 'Birth', death: 'Death', variant: 'Name in records', service: 'Service' },
  },
  mats: {
    title: 'Records', search: 'Find a person or a year', types: { birth: 'Birth', marriage: 'Marriage', death: 'Death', war: 'War', photo: 'Photo', other: 'Other' }, all: 'All',
    empty: 'Photos, certificates and scans are kept here', add: '+ Add a photo or document', pick: '+ Photo, scan or PDF', about: 'About', proves: 'What it confirms', says: 'What it says', checked: 'checked', unchecked: 'not checked yet',
    formTitle: 'New record', type: 'What is it', name: 'Title', year: 'Year or date', text: 'What is written or shown there', who: 'Who is it about', whoAdd: 'Add a person', bad: 'This file will not open. PDFs and JPG, PNG or WebP photos work.', big: 'The file is too big. Files up to 30 MB work.', badPhoto: 'This file will not open. JPG, PNG and WebP photos work.', locked: 'This PDF has a password. Save it without one and add it again.',
    pages: (n) => (n === 1 ? '1 page' : `${n} pages`), page: (n, of) => `${n} of ${of}`, prev: 'Previous page', next: 'Next page', savePdf: 'Download PDF', saveScan: 'Download scan', remove: 'Delete the record', sample: 'Invented document for the demo', doc: 'Document', piece: 'Part of a document', scans: { 'metryka-1908': 'page of a 1908 parish register with birth records', 'shliub-1930': '1930 marriage record', 'svidotstvo-1935': '1935 birth certificate', 'spovishchennia-1943': '1943 notice of a death in the war', 'foto-1958': '1958 wedding photo drawn as silhouettes', 'hospodarska-1946': 'page of a 1946 village household register' }, zoomIn: 'Enlarge the scan', zoomOut: 'Shrink the scan', none: 'No such records.', loading: 'Opening the photo…', gone: 'The file was not found.', failed: 'It did not load: no connection.', again: 'Try again', noScan: 'No scan', noScanHere: 'There is no scan here, only the record.',
    openAt: (s) => `Open on ${s}`, wholeAt: (s) => (s === 'FamilySearch' ? `Whole page on ${s}` : `Open on ${s}`), signIn: 'The site asks you to sign in, for free.', vpn: 'In Ukraine it opens only through a VPN.',
  },
  menu: {
    lang: 'Language', look: 'Appearance', looks: { auto: 'Auto', light: 'Light', dark: 'Dark' },
    open: 'Menu', title: 'Menu', where: 'Your tree is kept in this browser only.',
    me: 'Me in the tree', rename: 'Tree name', newName: 'New name', which: 'Who are you in this tree?', trees: 'My trees', save: 'Download a copy', load: 'Open a file', reset: 'Reset the example', wipe: 'Erase my tree', wipeSure: 'Erase the tree? Only a saved copy can bring it back.', wipeYes: 'Erase forever', swap: 'Replace your tree?', swapWhat: (a, n, b, m) => `This browser now has “${a}”, ${count(n, 'person', 'people')}. It will be replaced by “${b}”, ${count(m, 'person', 'people')}. The current tree cannot be restored unless you saved it to a file.`, swapYes: 'Replace', swapNo: 'Keep mine', badFile: 'This is not a family tree file, or it is damaged. Your current tree has not changed.', newerFile: 'The file was saved by a newer version. Reload the page and try again.',
    five: (s) => `Five relatives added in ${s}`, notFive: (n) => `Relatives added: ${n}`, time: (m, s) => `${m} min ${s} s`,
  },
  facts: { name: 'Name', maiden: 'Surname at birth', variant: 'Name in records', birth: 'Birth', death: 'Death', marriage: 'Marriage', service: 'Service', note: 'Note' },
  oops: 'Something went wrong. Your tree is saved, reload the page.', reload: 'Reload the page', loading: 'Opening…',
};
