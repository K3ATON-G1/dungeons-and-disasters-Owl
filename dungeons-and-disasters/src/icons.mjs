const artwork={
  group:'M8 13a4 4 0 0 0-4 4v2h16v-2a4 4 0 0 0-4-4 M2 15v-1a4 4 0 0 1 3-4 M22 15v-1a4 4 0 0 0-3-4|<circle cx="12" cy="8" r="3"/><path d="M5 8a2 2 0 1 1 2-3 M19 8a2 2 0 1 0-2-3"/>',
  wave:'M7 13V8a1.5 1.5 0 0 1 3 0v3-6a1.5 1.5 0 0 1 3 0v6-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7a5 5 0 0 1-5 5h-2c-2 0-3-1-4-2l-4-5a1.5 1.5 0 0 1 2-2l3 2 M3 4l2 2 M20 3l2 3',
  scroll:'M6 17V5a2 2 0 0 1 4 0v2h10v12a2 2 0 0 1-2 2H6a2 2 0 0 1 0-4h10v2a2 2 0 0 0 4 0 M10 10h6 M10 13h6',
  pigeon:'M3 15l5 1 2-3c-3-1-5-4-6-8 4 1 7 3 9 6l2-3a3 3 0 0 1 6 1l2 1-3 1c-1 4-4 7-8 7H6z M14 18l1 2 M14 20h5v2h-5z|<circle cx="19" cy="9" r=".65" fill="#b9934c" stroke="none"/>',
  notes:'M6 3h13v18H6z M9 3v18 M4 7h4 M4 12h4 M4 17h4 M12 8h4 M12 12h4 M12 16h3',
  sheet:'M5 3h9l5 5v13H5z M14 3v5h5 M8 16h8 M8 18h6|<circle cx="11" cy="10" r="2"/><path d="M8 14c0-2 6-2 6 0"/>',
  dice:'M12 2 22 8v8l-10 6L2 16V8z M12 2 5 15h14L12 2z M2 8l3 7 7 7 7-7 3-7',
  sync:'M9 4H4v5 M15 4h5v5 M20 15v5h-5 M4 15v5h5|<circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".7" fill="currentColor"/>',
  bow:'M6 3c11 1 14 13 3 18 M6 3l3 18 M3 14l17-5 M16 7l4 2-2 4',
  combatAxe:'M12 3v18 M10 21h4 M12 7C9 7 7 5 4 4l-2 5 2 5c3-1 5-3 8-3 3 0 5 2 8 3l2-5-2-5c-3 1-5 3-8 3z',
  gear:'M10 3h4l1 3 3-1 2 3-2 2v4l2 2-2 3-3-1-1 3h-4l-1-3-3 1-2-3 2-2v-4L4 8l2-3 3 1z|<circle cx="12" cy="12" r="3"/>',
  axe:'m5 20 10-13 M11 4l4-2 2 5 4 2c-1 4-4 5-7 4l-4-3',
  sword:'m4 20 4-4 m-3-3 6 6 M8 15l6-10 6-2-2 6-8 8',
  mace:'m4 20 10-10 M13 5l2-3 2 2 3-1 1 3 2 2-3 2-1 3-3-1-3 1-1-3 1-3z',
  quarterstaff:'M4 21 19 3 M7 21 21 6 M6 18l3 2 M16 6l3 2',
  dagger:'m5 20 4-5 m-2-3 6 6 M9 14l6-8 5-2-1 5-7 8',
  lightning:'M13 2 5 13h6l-1 9 9-12h-6z',
  frost:'M12 2v20 M3.3 7l17.4 10 M3.3 17l17.4-10 M9 4l3 3 3-3 M9 20l3-3 3 3 M4 11l4-1-1-4 M17 18l-1-4 4-1',
  fire:'M13 2c1 6 6 6 6 13a7 7 0 1 1-14 0c0-3 2-5 4-7 0 3 1 4 2 4 2-2 3-5 2-10z M12 21c-4-2-2-5 0-7 3 2 4 5 0 7',
  shadow:'M18 4a9 9 0 1 0 3 13c-7 2-12-6-7-11z M18 8v4 M16 10h4',
  nature:'M5 20c0-8 5-13 14-15 0 9-5 14-11 14 M4 21l10-10 M8 17c-5 1-7-3-6-8 4 0 7 2 7 5',
  light:'M12 2v4 M12 18v4 M2 12h4 M18 12h4 M5 5l3 3 M16 16l3 3 M5 19l3-3 M16 8l3-3|<circle cx="12" cy="12" r="4"/>'
};
export function iconImage(name) {
  const [path,details='']=artwork[name].split('|');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#b9934c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/>'+details+'</svg>';
  const image=document.createElement('img');
  image.src='data:image/svg+xml,'+encodeURIComponent(svg);
  image.alt='';
  image.className='ui-icon';
  return image;
}
