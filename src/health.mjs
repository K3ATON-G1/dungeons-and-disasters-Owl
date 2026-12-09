export function adjustedHealth(sheet, amount, damage) {
  if(!/^\d+$/.test(amount))throw Error('Enter a whole number of zero or more.');
  const n=BigInt(amount), temp=BigInt(sheet.tempHp??'0');
  if(!damage){
    const total=BigInt(sheet.hp)+n, max=BigInt(sheet.max);
    const overflow=total>max?total-max:0n;
    return {...sheet,hp:Number(total-overflow),tempHp:String(temp+overflow)};
  }
  const spent=n>temp?temp:n;
  const left=BigInt(sheet.hp)-(n-spent);
  return {...sheet,tempHp:String(temp-spent),hp:Number(left<0n?0n:left)};
}

export function healthAppearance(hp, max) {
  const ratio = Math.min(1, Math.max(0, hp / max));
  return {ratio, color: 'hsl(' + Math.round(105 * ratio) + ' 77% 56%)', low: hp < 20};
}
