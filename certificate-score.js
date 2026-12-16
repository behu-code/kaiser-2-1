const scores = Object.freeze([0,12.4,18.1,22.3,25.6,28.3,30.6,32.6,34.3,35.8,37.2,38.9,40.5,42,43.5,44.9,46.3,47.7,49.1,50.4,51.7,53,54.3,55.6,56.9,58.1,59.3,60.5,61.6,62.55,63.42,64.2,64.97,65.21,66.1,67,67.9,68.85,69.9,70.85,71.9,73,74.2,75.5,76.9,78.4,80,81.8,83.7,85.8,88.1,90.6,93.3,96.4,100,100]);
export function certificateScore(correct,total) {
  if (!Number.isInteger(correct)||!Number.isInteger(total)||total<=0||correct<0||correct>total) throw new RangeError('Invalid score');
  const x=55*correct/total, lo=Math.floor(x), hi=Math.ceil(x);
  const score=Number((scores[lo]+(scores[hi]-scores[lo])*(x-lo)).toFixed(2));
  const percent=Number((score>=65?100:score>=46?70+(score-46)*30/19:score*70/46).toFixed(2));
  const level=score>=70?'A+':score>=65?'A':score>=60?'B+':score>=55?'B':score>=50?'C+':score>=46?'C':null;
  return {score,percent,level,eligible:level!==null,scale:'kaiser-custom-v1'};
}
