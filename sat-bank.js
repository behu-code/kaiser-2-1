import {expandedBank} from './sat-expanded.js';
export const MOCKS=Array.from({length:100},(_,i)=>({id:'sat-'+(i+1),title:'KAISER SAT Mock '+String(i+1).padStart(2,'0'),questions:98,minutes:134}));
function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296}
function shuffle(a,r){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const ctx=[
 ['urban gardens','soil moisture','watering schedules','seedling survival'],['coastal marshes','salt levels','tidal patterns','plant growth'],['school libraries','reading habits','book availability','student engagement'],['solar farms','panel temperature','shade patterns','energy output'],['community theaters','audience size','ticket prices','attendance'],['mountain trails','surface erosion','rainfall','trail condition'],['museum exhibits','visitor movement','signage','time spent viewing'],['city buses','travel time','route frequency','ridership'],['orchards','fruit yield','pollinator visits','harvest size'],['wetlands','bird abundance','water depth','nesting success'],['public parks','air temperature','tree cover','visitor comfort'],['workshops','product quality','training time','worker accuracy'],['river habitats','fish abundance','stream flow','species diversity'],['art studios','paint durability','humidity','surface quality'],['bike lanes','cycling rates','road design','traffic safety'],['greenhouses','leaf growth','light exposure','plant health'],['research archives','document access','catalog design','search efficiency'],['aquariums','water clarity','filter settings','animal health'],['neighborhood markets','food waste','delivery timing','sales'],['music ensembles','rhythmic accuracy','practice schedules','performance quality'],['robotics labs','sensor accuracy','calibration','navigation'],['forest plots','seed dispersal','wind speed','tree recruitment'],['language classes','vocabulary retention','review frequency','quiz performance'],['clay workshops','crack formation','firing temperature','ceramic strength'],['observatories','image clarity','cloud cover','measurement precision'],['recycling centers','sorting accuracy','label design','material recovery'],['desert reserves','animal activity','temperature','habitat use']
];
const names=['Avery','Mina','Jules','Noor','Ravi','Elena','Samira','Theo','Lina','Omar','Iris','Nico','Tara','Maya','Remy','Sofia','Kai','Leila'];
function mc(prompt,correct,distractors,explanation,topic,r){return {prompt,options:shuffle([correct,...distractors],r),answer:correct,explanation,topic}}
function rw(seed,level){const r=rng(seed),hard=level==='hard',easy=level==='easy';return shuffle(ctx.map(([place,measure,factor,outcome],i)=>{
 let n=names[(seed+i)%names.length],a=12+(seed+i)%18,b=a+5+(i%7),c=b+3;
 switch((i+seed)%9){
 case 0:{const w=hard?'corroborate':easy?'support':'substantiate';return mc('During a study of '+place+', '+n+' collected independent records that agreed with the original measurements of '+measure+'. Those records helped ___ the earlier findings. Which choice completes the text most logically and precisely?',w,['conceal','contradict','postpone'],'The records agree with the findings, so the correct word means to confirm them.','Craft and Structure',r);}
 case 1:return mc('A team studying '+place+' expected changes in '+factor+' to affect '+outcome+'. Over three months, they observed an improvement in '+outcome+', but they did not isolate '+factor+' from other variables. Which conclusion is best supported?','The improvement was observed, but its cause remains uncertain.',['The team proved that '+factor+' caused the improvement.','No improvement occurred.','All other variables were irrelevant.'],'An observed relationship alone does not establish causation.','Information and Ideas',r);
 case 2:return mc('In a study of '+place+', researchers measured a performance index before and after changing '+factor+'. Group A: before '+a+', after '+b+'. Group B: before '+b+', after '+c+'. Which statement accurately describes the data?','Group A improved by more points than Group B.',['Group B declined.','Both groups improved equally.','Group A had a higher final index than Group B.'],'A increased by '+(b-a)+'; B increased by '+(c-b)+'.','Information and Ideas',r);
 case 3:return mc('The team initially assumed that '+factor+' was the only influence on '+outcome+'. ___, later measurements in '+place+' revealed that several other variables mattered. Which transition is most logical?',hard?'Nevertheless':'However',['Therefore','Similarly','For example'],'The second sentence contrasts with the initial assumption.','Expression of Ideas',r);
 case 4:return mc('The collection of records from '+place+', including notes on '+measure+' and '+factor+', ___ a valuable resource for future studies. Which choice conforms to standard English conventions?','is',['are','were','have been'],'The singular subject “collection” requires a singular verb.','Standard English Conventions',r);
 case 5:return mc('While investigating '+place+', '+n+' noticed a recurring pattern in '+measure+' ___ the observation prompted a second study. Which choice conforms to standard English conventions?',';',['(no punctuation)',',','and,'],'A semicolon joins two independent clauses.','Standard English Conventions',r);
 case 6:return mc('Student notes: • '+n+' investigated '+place+'. • The research focused on '+measure+'. • The team collected observations at '+a+' sites. • The report was published in June. The student wants to emphasize the scale of data collection. Which choice most effectively uses relevant information?','The study collected observations at '+a+' sites.',['The study was published in June.',n+' investigated '+place+'.','The research focused on '+measure+'.'],'Only the correct choice quantifies the scale of the collection.','Expression of Ideas',r);
 case 7:return mc('Text 1: Researchers studying '+place+' argue that changing '+factor+' can improve '+outcome+'. Text 2: '+n+' agrees that '+factor+' may matter, but argues that existing studies are too short to establish lasting benefits. How would '+n+' most likely respond to Text 1?','The proposed benefit is plausible, but longer studies are needed.',['The proposed benefit is impossible.','The evidence already proves a lasting benefit.','The topic is unrelated to the research.'],'Text 2 acknowledges the possibility while questioning the duration of evidence.','Craft and Structure',r);
 default:return mc('Researchers studying '+place+' proposed that changes in '+factor+' improve '+outcome+'. Which finding, if true, would most directly '+(hard?'undermine':'support')+' the proposal?',hard?'A controlled comparison found no change in '+outcome+'.':'A controlled comparison found an improvement in '+outcome+'.',[hard?'A controlled comparison found an improvement in '+outcome+'.':'A controlled comparison found no change in '+outcome+'.','The researchers presented their methods at a conference.','The study included a detailed description of '+place+'.'],hard?'A controlled null result challenges the proposed effect.':'A controlled improvement supports the proposed effect.','Information and Ideas',r);
 }
}),r)}
function math(seed,level){const r=rng(seed),hard=level==='hard',easy=level==='easy';return Array.from({length:22},(_,i)=>{
 let a=2+Math.floor(r()*8),b=3+Math.floor(r()*10),x=2+Math.floor(r()*12),c=a*x+b,p=hard?2+Math.floor(r()*5):1;let prompt,ans,why,topic='Algebra';
 switch(i%11){
 case 0:prompt='If '+a+'x + '+b+' = '+c+', what is x?';ans=x;why='Subtract '+b+' and divide by '+a+'.';break;
 case 1:prompt='A line passes through (0, '+b+') and ('+x+', '+c+'). What is its slope?';ans=a;why='Slope = rise / run = '+a+'.';break;
 case 2:topic='Advanced Math';prompt='The function f(x) = (x − '+a+')(x + '+b+'). What is its positive zero?';ans=a;why='Set each factor equal to zero.';break;
 case 3:topic='Problem-Solving and Data Analysis';prompt='A price of $'+100*a+' is increased by '+b+'%. What is the new price in dollars?';ans=a*(100+b);why='Multiply by 1 + '+b+'/100.';break;
 case 4:topic='Geometry and Trigonometry';prompt='A right triangle has legs '+3*a+' and '+4*a+'. What is the length of its hypotenuse?';ans=5*a;why='Use the Pythagorean theorem (3-4-5 ratio).';break;
 case 5:topic='Advanced Math';prompt='If f(t) = '+a+'t² + '+b+', what is f('+(p+x)+')?';ans=a*(p+x)**2+b;why='Substitute the input, square it, then multiply and add.';break;
 case 6:prompt='A system is given by y = '+a+'x + '+b+' and y = '+(a+p)+'x + ('+(b-p*x)+'). What is the x-coordinate of its solution?';ans=x;why='Set the expressions equal and solve for x.';break;
 case 7:topic='Problem-Solving and Data Analysis';prompt='The mean of '+a+', '+(a+2)+', '+(a+4)+', and k is '+(a+3)+'. What is k?';ans=a+6;why='Multiply the mean by 4 and subtract the known values.';break;
 case 8:topic='Geometry and Trigonometry';prompt='A circle has radius '+a+'. Its area is kπ. What is k?';ans=a*a;why='Area = πr².';break;
 case 9:topic='Advanced Math';prompt=hard?'The quadratic x² − '+(a+b)+'x + k has roots '+a+' and '+b+'. What is k?':'If 2^x = '+2**a+', what is x?';ans=hard?a*b:a;why=hard?'The product of the roots of a monic quadratic equals the constant term.':'Express both sides as powers of 2.';break;
 default:topic='Problem-Solving and Data Analysis';prompt='A machine produces '+a*b+' items in '+b+' minutes at a constant rate. How many does it produce in '+x*p+' minutes?';ans=a*x*p;why='The rate is '+a+' per minute.';
 }
 if(hard&&i%3===0){prompt+=' Give the value of the requested quantity multiplied by '+p+'.';ans*=p;why+=' Multiply by '+p+'.';}
 if(i%4===3)return {prompt,answer:String(ans),options:null,explanation:why,topic};
 return mc(prompt,String(ans),[String(ans+1),String(ans+Math.max(2,a)),String(ans-1)],why,topic,r)
})}
export function bank(mockId){const n=MOCKS.findIndex(m=>m.id===mockId)+1;if(!n)throw Error('Unknown mock');if(n>=39)return form39(n-39);if(n>=21)return newForm(n-21);if(n>=4)return expandedBank(n);const seed=n*971;return {rw1:rw(seed,'medium'),rwEasy:rw(seed+22,'easy'),rwHard:rw(seed+58,'hard'),m1:math(seed+81,'medium'),mEasy:math(seed+104,'easy'),mHard:math(seed+132,'hard')}}
export function correct(q,value){if(value===undefined||value===null||String(value).trim()==='')return false;if(q.options)return q.answer===String(value);const s=String(value).trim();if(!/^[-+]?\d+(?:\.\d+)?(?:\/[-+]?\d+(?:\.\d+)?)?$/.test(s))return false;const [a,b]=s.split('/').map(Number);return Math.abs((b===undefined?a:a/b)-Number(q.answer))<1e-8}
export const route=(n,total)=>n>=Math.ceil(total*.69)?'Hard':'Easy';
export function scale(first,second,total,track){const raw=first+second;return Math.max(200,Math.min(800,10*Math.round((200+(track==='Hard'?600:460)*raw/(total*2))/10)))}

// KAISER practice forms 21–38. Deterministic variants, server-side answer keys.
const fields = `pottery|kiln marks|sherds
astronomy|light curves|stars
ecology|germination rates|seeds
book history|binding patterns|volumes
photography|exposure times|negatives
geology|mineral deposits|rocks
linguistics|vowel shifts|recordings
architecture|roof angles|houses
musicology|tempo changes|performances
botany|leaf shapes|plants
urban planning|traffic counts|intersections
textiles|weave patterns|fabrics
hydrology|flow rates|streams
ornithology|flight paths|birds
cartography|contour lines|maps
marine biology|growth rings|corals
archaeology|tool marks|artifacts
poetry|rhyme schemes|sonnets
acoustics|echo durations|halls
paleontology|tooth shapes|fossils
agriculture|crop yields|farms
forestry|canopy heights|woodlands
dance|step sequences|routines
typography|letter widths|typefaces
materials science|fracture patterns|alloys
conservation|pigment traces|murals
meteorology|wind speeds|stations
zoology|feeding cycles|mammals
cinema|shot lengths|films
transportation|travel times|routes
entomology|wing lengths|beetles
economics|price changes|markets
ceramics|glaze colors|tiles
history|postal markings|letters
engineering|load limits|bridges
oceanography|wave heights|coastal sites
design|color contrasts|posters
literature|narrative shifts|novels
horticulture|bloom dates|orchards
climatology|rainfall totals|regions
education|attendance rates|schools
theater|lighting cues|productions
volcanology|lava flows|volcanoes
music|chord changes|songs
soil science|nutrient levels|plots
publishing|margin widths|editions
sculpture|surface textures|statues
limnology|water temperatures|lakes
journalism|headline lengths|newspapers
demography|migration rates|districts
sports science|stride lengths|runners
robotics|response times|sensors
energy research|power outputs|turbines
numismatics|mint marks|coins`.split('\n').map(x=>x.split('|'));
const authors='Ali Chen Cruz Patel Singh Diaz Park Okafor Lee Yun Khan Bell Rossi Tran Santos Kim Das Ito Ahmed Roy Silva Lim Zhang Lin Gomez Karim Morgan Reed Hall Lopez Zhao Sen Jones Soto Shah Hu Clark Taylor Yang Wu Aliyev Rao Martin Vega Lewis Ford Brown Young Green Grant King Scott Evans Wood'.split(' ');
const words=`tentative|offered only as a possibility pending further research|definitive|irrelevant|unintelligible
meticulous|attentive even to discrepancies in the last decimal place|careless|unrelated|impatient
sparse|limited to a few isolated entries|abundant|redundant|continuous
anomalous|unlike any of the other observations|typical|predictable|routine
accessible|easy for readers without specialized training to understand|opaque|technical|misleading
impartial|equally critical of both competing theories|biased|partisan|dismissive
novel|unlike anything previously attempted in the field|customary|obsolete|familiar
ambiguous|open to two incompatible interpretations|explicit|unmistakable|conclusive
robust|unchanged even when several assumptions were relaxed|fragile|erratic|sensitive
exhaustive|inclusive of every known example|selective|partial|brief
inconsistent|different each time the same procedure was repeated|stable|uniform|reliable
concise|expressed in just a few carefully chosen words|verbose|lengthy|repetitive
plausible|credible in light of independent evidence|absurd|baseless|impossible
peripheral|only tangentially related to the central question|essential|fundamental|central
provisional|subject to revision as new records emerged|irrevocable|permanent|final
redundant|a needless repetition of information already supplied|essential|innovative|indispensable
negligible|too small to affect the conclusion|substantial|decisive|enormous
divergent|increasingly far apart despite a shared starting point|identical|convergent|indistinguishable
corroborate|provide independent support for|undermine|conceal|discredit
reconcile|resolve the apparent conflict between|obscure|exaggerate|disregard
quantify|determine the numerical magnitude of|ignore|dispute|amplify
replicate|produce a second instance of|reject|question|prevent
refute|demonstrate the falsity of|endorse|accept|affirm
scrutinize|examine every detail of|overlook|dismiss|invent
mitigate|reduce the severity of|aggravate|intensify|cause
isolate|study separately|combine|confuse|integrate
anticipate|predict in advance|overlook|forget|dismiss
substantiate|supply concrete evidence for|deny|contradict|invent
elucidate|clarify|complicate|conceal|distort
constrain|set an upper limit on|expand|maximize|increase
discern|detect|create|erase|suppress
attribute|explain the change as the result|overstate|hide|oppose
synthesize|integrate|discard|separate|fragment
challenge|call into question|confirm|embrace|validate
preserve|safeguard|alter|replace|destroy
invalidate|demonstrate the weakness of|verify|justify|support`.split('\n').map(x=>x.split('|'));
function section(n,t,math){
 const k=3*n+t, d=[1,0,2][t];let seed=4213+k*999+(math?100:0);
 function rand(m){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed*m/4294967296)}
 let out=[];
 function add(topic,prompt,answer,wrong,explanation){
 let options=wrong?[...new Set([answer,...wrong].map(String))].slice(0,4):null;
 if(options){if(options.length!==4)throw Error(prompt);for(let j=3;j;j--){let h=rand(j+1);[options[h],options[j]]=[options[j],options[h]]}}
 out.push({topic,prompt,options,answer:String(answer),explanation});
 }
 if(!math)for(let i=0;i<27;i++){
 const [field,x,y]=fields[(k+17*i)%54],a=authors[(k+7*i)%54],b=authors[(k+7*i+11)%54],num=30+k+i,year=1960+k;
 const grammar=' Which choice completes the text so that it conforms to the conventions of Standard English?',trans=' Which choice completes the text with the most logical transition?',goal='Which choice most effectively uses relevant information from the notes to accomplish this goal?';
 const q=(p,r,w,e,topic='Information and Ideas')=>add(topic,p,r,w,e);
 if(d===2 && i>=14 && i<25){
 const rule=(p,r,w,e)=>q(p+grammar,r,w,e,'Standard English Conventions');
 const connect=(p,r,w,e)=>q(p+trans,r,w,e,'Expression of Ideas');
 switch(i){
 case 14:rule('Neither the original inventory of '+y+' nor the two lists that supplement it _____ a date for every entry.','provide',['provides','has provided','is providing'],'With neither … nor, the nearer subject lists governs the plural verb.');continue;
 case 15:rule('In '+year+', '+a+' announced that the team _____ its study of '+x+' the following year.','would publish',['has published','publishes','had published','will have published'],'Would publish expresses a future event viewed from a past announcement.');continue;
 case 16:rule('Often mistaken for an exhaustive survey of '+y+', _____ only the examples that were available locally.',a+'’s catalog documents',[a+' documents','the researchers document','local curators documented'],'Only the catalog can logically be mistaken for a survey.');continue;
 case 17:rule('The team had assumed that the records of '+x+' were complete. The earliest files were missing, _____ the gap undermined the analysis.','however, and',['however,','however','however and,'],'Commas set off however, and the coordinating conjunction joins independent clauses.');continue;
 case 18:rule('The exhibition features studies of '+x+' by three scholars: '+a+', who wrote the introduction'+ '_____ '+b+', who provided illustrations; and Park, who assembled the index.',';',[',',':',' and'],'Semicolons separate list items that already contain commas.');continue;
 case 19:rule('The two teams each compiled a separate index of '+y+'. Comparing the _____ indexes revealed discrepancies.','teams’',['team’s','teams','teams’s'],'The plural possessive teams’ refers to indexes belonging to both teams.');continue;
 case 20:rule('The only part of the study that survived the flood—a set of diagrams illustrating '+x+'_____ now on display.','—is',['—are',', is',' are'],'The second dash closes the interruption. The singular part requires is.');continue;
 case 21:rule('That the records of '+x+' appear in several independent archives _____ the claim that all surviving evidence comes from a single collection.','weakens',['weaken','have weakened','are weakening'],'The entire that-clause is a single subject, so it takes a singular verb.');continue;
 case 22:connect('A catalog of '+y+' may appear neutral because it lists only measurements. _____ deciding which dimensions deserve to be measured is itself an interpretive act.','Even so,',['As a result,','For instance,','Similarly,'],'The second sentence qualifies the apparent neutrality of the catalog.');continue;
 case 23:connect(a+' did not merely correct a few dates in the archive of '+field+'. _____ the scholar reconstructed the chronology from the original documents, changing the sequence of entire decades.','In fact,',['Nevertheless,','By contrast,','Likewise,'],'The second statement amplifies the first by explaining the scale of the revision.');continue;
 case 24:connect('The first phase of the project involved cataloging '+y+'. _____ a separate team was developing the software that would eventually make those records searchable. The two efforts ran concurrently.','Meanwhile,',['Subsequently,','Previously,','Consequently,'],'Concurrent activities take place at the same time.');continue;
 }
}
if(i<4){
 const j=(n*2+i%2+7*t)%18+(i>=2?18:0),[word,hint,...w]=words[j];
 const subject=['conclusion','review','evidence','finding','summary','assessment','approach','statement','result','catalog','output','description','hypothesis','issue','estimate','appendix','difference','pair of estimates'][j];
 const obj=['the initial findings','the two accounts','the discrepancy','the observed effect','the prevailing claim','the original report','the impact of missing records','one factor','the change','the claim','the process','the sample size','a faint signal','the change to a single cause','the separate findings','the consensus','the raw data','the inference'][j-18];
 q('In a study of '+x+', '+a+(i<2?' described the '+subject+' as _____. Specifically, it was '+hint+'.':' sought to _____ '+obj+'. Specifically, the aim was to '+hint+' '+(j===31?'of a single factor.':j===25?'one factor.':j===33?'the raw data.':obj+'.'))+' Which choice completes the text with the most logical and precise word or phrase?',word,w,'The clue “'+hint+'” gives the intended meaning of “'+word+'.”','Craft and Structure');continue}
 switch(i){
 case 4:q('In '+a+'’s essay on '+field+', the author writes, “A single example can carry the weight of an argument only if we know how it was selected.” As used in the text, what does “carry” most nearly mean?','Support',['Transport','Publish','Remember'],'The example serves as evidence supporting a claim.','Craft and Structure');break;
 case 5:q('For decades, scholars of '+field+' relied on a catalog compiled in '+year+'. The catalog omitted '+y+' that were difficult to classify. Yet recent papers still treat its entries as representative of all '+y+'. What is the main purpose of the second sentence?','To identify a limitation that casts doubt on a later assumption',['To explain why a classification was universally accepted','To introduce a remedy adopted by recent authors','To establish when the catalog was published'],'Excluding difficult cases may bias the sample used by later authors.','Craft and Structure');break;
 case 6:q('Text 1: '+a+' argues that a common system for describing '+x+' would make independent studies easier to compare. Text 2: '+b+' agrees that comparisons matter but notes that a single classification can erase local distinctions. Researchers should retain their original labels alongside any shared ones. How would '+b+' most likely respond to '+a+'?','By acknowledging the benefit while proposing a safeguard',['By rejecting comparisons altogether','By asserting that local labels are already identical','By urging researchers to discard their original labels'],'Text 2 accepts the goal of comparison and adds a way to protect local distinctions.','Craft and Structure');break;
 case 7:q('When the last visitor had gone, '+a+' returned to the display of '+y+'. For six months, every label had been a problem to solve. Now, free to look without a pencil in hand, the curator noticed how beautifully the shadows fell. What change does the passage emphasize?','The curator shifts from editorial work to aesthetic appreciation.',['The curator becomes dissatisfied with the labels.','A visitor persuades the curator to revise the exhibit.','The curator decides to move the display outside.'],'The pencil represents editing, while the shadows draw attention to visual beauty.');break;
 case 8:q(a+' examined '+num+' records of '+x+'. The oldest records used a different notation, so the team translated them into the newer system before making comparisons. Why did the team translate the records?','To make observations recorded in different systems comparable',['To increase the number of observations','To determine who created the older system','To eliminate older observations'],'Conversion to one notation permits comparisons across periods.');break;
 case 9:q('Two teams independently classified '+y+' using the same guide. They agreed on '+num+' of 100 cases. After the guide included examples illustrating ambiguous categories, agreement rose to '+(num+6)+' of 100 new cases. Which finding most weakens the claim that the examples caused the increase?','The new cases included far fewer borderline examples.',['Both teams read the revised guide.','The teams worked independently in both rounds.','Each round contained 100 cases.'],'An easier second sample could explain higher agreement without any effect of the guide.');break;
 case 10:case 11:{let z=num+d+3;
 q('Records of '+x+' meeting a quality standard (out of 100 per group)\nGroup | '+year+' | '+(year+1)+'\nA | '+num+' | '+z+'\nB | '+(num-5)+' | '+(z+1)+'\n'+a+' claims that '+(i===10?'the groups reversed their ranking.':'group B improved more than group A.')+' Which choice best supports the claim?',i===10?'B trailed A by 5 records but later led by 1.':'B gained '+(z-num+6)+' records, whereas A gained '+(z-num)+'.',['A and B ended with identical counts.','Only B increased its count.','A led B by 5 records in both years.'],'A gained '+(z-num)+' and B gained '+(z-num+6)+', moving B from 5 behind to 1 ahead.');break}
 case 12:q('The earliest surviving account of '+x+' in a regional archive dates to '+year+'. A flood destroyed most earlier files. A historian argues that local interest began in '+year+'. Which choice best evaluates this argument?','It overlooks the possibility that earlier accounts were lost.',['It establishes that the flood occurred in '+year+'.','It proves that no later records survived.','It relies on too many surviving early accounts.'],'The absence of surviving documents is insufficient to establish when interest began.');break;
 case 13:q('A model of '+x+' fitted the original sample of '+num+' observations almost perfectly. On an independent sample, however, a simpler model made fewer errors. If the objective is accurate prediction for previously unseen cases, these results suggest that _____.','the simpler model may be preferable despite its poorer fit to the original observations.',['fitting the original observations guarantees accurate predictions.','the independent sample must contain errors.','neither model can make any useful prediction.'],'The independent sample tests the stated objective directly.');break;

 default:{
 let g=(p,r,w,e)=>q(p+grammar,r,w,e,'Standard English Conventions');
 let tr=(p,r,w,e)=>q(p+trans,r,w,e,'Expression of Ideas');
 switch(i){
 case 14:g('The collection of reports on '+x+', along with several notebooks, _____ in the university archive today.','remains',['remain','have remained','are remaining'],'The singular subject collection takes remains. The intervening phrases do not change its number.');break;
 case 15:g('By the time '+b+' published a review in '+(year+9)+', '+a+' _____ the survey of '+y+' three years earlier.','had completed',['will complete','completes','has completed'],'The past perfect marks completion before another past event.');break;
 case 16:g('To compare '+x+' across regions, _____ a consistent method of recording observations. ',a+' devised',['devised by '+a+' was','the records of '+a+' was','it were necessary to devise'],'The introductory infinitive describes the purpose of the person doing the comparing.');break;
 case 17:g(a+' studied '+x+' in two _____ both institutions provided access to their records.','museums;',['museums,','museums','museums, however,'],'A semicolon separates the two complete independent clauses.');break;
 case 18:g('The project involved three tasks_____ locating records of '+x+', checking dates, and comparing entries.',':',[',',';',' and'],'A colon introduces the list following the complete clause.');break;
 case 19:g('The two researchers shared one database of '+x+'. Both _____ notes were included in the final release.','researchers’',['researcher’s','researchers','researcher'],'The notes belong to two researchers. The apostrophe follows the plural s.');break;
 case 20:g('The report by '+a+', a specialist in '+field+'_____ includes an illustrated appendix.',',',[';',':','—'],'The nonessential description starts with a comma and must close with a matching comma.');break;
 case 21:g('The students learned to identify '+y+', to record their observations, and _____ their conclusions.','to defend',['defending','defended','they defend'],'Three parallel infinitives are needed: to identify, to record, and to defend.');break;
 case 22:tr(a+' expected little variation in '+x+'. _____ the observations differed sharply from one site to the next.','However,',['Accordingly,','For instance,','Similarly,'],'The observation contradicts the prediction.');break;
 case 23:tr('The archive indexed its files on '+field+' by date alone. _____ finding all the files by a particular author required checking every entry.','Consequently,',['Conversely,','Nevertheless,','Likewise,'],'The inefficient search is a consequence of the indexing method.');break;
 case 24:tr('Researchers can describe '+x+' using several visual formats. _____ '+a+' used a sequence of annotated diagrams.','For example,',['Instead,','In contrast,','Therefore,'],'The diagrams illustrate one of the possible formats.');break;
 case 25:case 26:{
 let later=i===25;
 q('While researching a topic, a student has taken the following notes:\n• '+a+' compiled a catalog of '+y+' in '+year+'.\n• It contained '+num+' entries.\n• '+b+' expanded the catalog in '+(year+8)+'.\n• The expanded edition contained '+(num+15)+' entries.\nThe student wants to '+(later?'emphasize the change in the number of entries.':'identify the compiler and date of the first edition.')+' '+goal,later?'The catalog grew from '+num+' to '+(num+15)+' entries in eight years.':a+' compiled the first catalog of '+y+' in '+year+'.',[b+' expanded the catalog in '+(year+8)+'.','The catalog concerns '+y+'.',later?a+' compiled the original catalog.':'The two editions differ by 15 entries.'],later?'Both counts are given, making the change explicit.':'The sentence supplies both the original compiler and year.','Expression of Ideas');break}
 }
 }
 }
 }
 else {
 let u=5+rand(16)+d*4,v=3+rand(8),h=2+rand(6),r=4+rand(11),c=k+11;
 function m(p,z,why,topic='Algebra',wrong=[]){
 const spring=[3,8,12,16,20].includes(out.length);
 add(topic,p,z,spring?null:[...wrong,z+v,z-h,z+1,z+2,z-1,z+5].filter(x=>x!==z),why);
 }
 const adv='Advanced Math',data='Problem-Solving and Data Analysis',geo='Geometry and Trigonometry';
 if(d===2){
 m('A vendor sells passes for $'+v+' each. After a flat fee of $'+c+' and a commission of 20% of gross sales, net revenue is $'+(4*v*u-c)+'. How many passes were sold?',5*u,'Add the flat fee back, then divide by 0.8 times the price per pass.','Algebra',[4*u,5*u-1,5*u+1]);
 }else m('A rental costs $'+c+' plus $'+v+' per hour. How many hours does a rental costing $'+(c+v*u)+' cover?',u,'Subtract '+c+' and divide the remaining '+v*u+' by '+v+'.','Algebra',[u+1,u-1,v*u]);
 m('The line through ('+c+', '+r+') and ('+(c+h)+', '+(r+h*v)+') has what slope?',v,'Rise over run is '+h*v+'/'+h+' = '+v+'.','Algebra',[v*h,h,v+1]);
 m('Of '+100*c+' ballots, '+u+'% were mailed. How many were mailed?',c*u,'Multiply '+100*c+' by '+u+'/100.',data,[u,100*c-u,100*c-c*u]);
 m(v+'(x − '+c+') + '+h+' = '+(v*u+h)+'. What is x?',u+c,'Subtract '+h+', divide by '+v+', then add '+c+'.');
 m('If f(x) = '+v+'x² − '+c+', what is f('+h+')?',v*h*h-c,'Square '+h+' before multiplying by '+v+' and subtracting '+c+'.',adv,[v*h-c,v*h*h+c,v*h*h]);
 if(d===2){
 m('A closed cube of edge '+c+' is cut by two parallel planes into three rectangular solids. Both cuts are parallel to the base. What is the combined surface area of the solids?',10*c*c,'Each cut exposes two square faces, adding four to the original six.',geo,[6*c*c,8*c*c,12*c*c]);
 }else m('A cube has edge length '+c+' cm. What is its surface area in square centimeters?',6*c*c,'Each of six faces has area '+c*c+'.',geo,[c*c,c**3,4*c*c]);
 if(d===2){
 m('Working alone, one pump fills a tank in '+c*3+' minutes and a second fills it in '+c*6+' minutes. At constant rates, how many minutes do they need together?',2*c,'The rates sum to 3/('+6*c+'), or one tank per '+2*c+' minutes.',data,[c,3*c,9*c]);
 }else m('A machine makes '+c*v+' parts in '+v+' minutes at a constant rate. How many parts will it make in '+u+' minutes?',c*u,'The rate is '+c+' parts per minute. Multiply by '+u+'.',data,[c,v*u,c*(u+1)]);
 m('For what greatest integer x is '+v+'x + '+c+' < '+(c+u*v)+'?',u-1,'Solving gives x < '+u+'. The strict inequality excludes '+u+'.','Algebra',[u,u+1,u-2]);
 m('If x + y = '+(c+u)+' and '+v+'x + '+(v+1)+'y = '+(v*(c+u)+u)+', what is y?',u,'Subtract '+v+' times the first equation from the second. The x terms cancel.');
 m('A population initially contains '+c*100+' cells and doubles every '+v+' hours. How many cells are present after '+(v*(2+d))+' hours?',c*100*2**(2+d),'There are '+(2+d)+' doubling periods. Multiply the initial size by 2 raised to that power.',adv,[c*100*(2+d),c*100,c*100*2**(3+d)]);
 m('The graph of y = (x − '+c+')² + '+u+' intersects y = '+(u+h*h)+' twice. What is the larger x-coordinate?',c+h,'Taking square roots gives x − '+c+' = ±'+h+'.',adv,[c-h,c,c+h*h]);
 m('For a data set with mean '+c+' and '+v+' values, an additional value of '+(c+(v+1)*h)+' is recorded. What is the new mean?',c+h,'The extra value exceeds the old mean by '+(v+1)*h+'. Divide this excess by '+(v+1)+' and add it to '+c+'.',data,[c,c+h+1,c+(v+1)*h]);
 m('A circle has equation x² + y² − '+2*c+'x + '+2*v+'y + '+(c*c+v*v-h*h)+' = 0. What is its radius?',h,'Complete both squares to obtain (x − '+c+')² + (y + '+v+')² = '+h*h+'.',geo);
 m('A line perpendicular to y = −x/'+v+' + '+c+' passes through ('+h+', '+r+'). What is its y-intercept?',r-h*v,'The perpendicular slope is '+v+'. Substitute the point into y = '+v+'x + b.', 'Algebra',[r+h*v,c,r]);
 m('For x ≠ '+c+', the expression (x² − '+(c+v)+'x + '+c*v+')/(x − '+c+') equals x − a. What is a?',v,'The numerator factors as (x − '+c+')(x − '+v+'). Cancel the allowed factor.',adv,[c,c+v,c*v]);
 m('A right triangle has legs '+3*c+' and '+4*c+'. What is the altitude from the right angle to the hypotenuse, multiplied by 5?',12*c,'The hypotenuse is '+5*c+'. Equate the two area formulas to get altitude = '+12*c+'/5.',geo,[5*c,6*c,24*c]);
 if(d===2){
 m('For a positive constant a, the equation x² − '+2*c+'x + '+(c*c-h*h)+' + a² = 0 has one distinct real root. What is a?',h,'Completing the square gives (x − '+c+')² = '+h*h+' − a². Set the right side to zero and take the positive root.',adv);
 }else m('The quadratic x² − '+2*c+'x + b = 0 has exactly one real solution. What is b?',c*c,'Zero discriminant requires '+4*c*c+' − 4b = 0.',adv);
 m('A system has no solution: '+v+'x + '+h+'y = '+c+' and ax + '+h*u+'y = '+(c*u+1)+'. What is a?',v*u,'Parallel lines require multiplying both variable coefficients by '+u+'. The constants are not proportional.','Algebra',[u,h*u,c*u]);
 m('A sample has '+c+' red beads and '+u+' blue beads. How many blue beads must be added so that exactly 25% of all beads are red?',3*c-u,'The final total must be '+4*c+'. Subtract the initial total of '+(c+u)+'.',data,[4*c-u,3*c,4*c]);
 m('The function g(x) = '+v+'(x − '+c+')(x − '+(c+2*h)+') reaches its minimum at x = p. What is g(p)?',-v*h*h,'The midpoint of the roots is '+(c+h)+'. The factors there are '+h+' and −'+h+'.',adv,[c+h,v*h*h,-h*h]);
 m('A rectangular plot has perimeter '+2*(2*c+v)+' meters. Its length exceeds its width by '+v+' meters. What is the area in square meters?',c*(c+v),'The sum of the sides is '+(2*c+v)+'. Subtract the difference and halve to get width '+c+'. Multiply by '+(c+v)+'.');
 m('If '+v+'^(2x − '+c+') = '+v**2+'^(x/2 + '+h+'), what is the value of '+(d+1)+'x?',(d+1)*(c+2*h),'Rewrite '+v**2+' as '+v+'². Equating exponents gives 2x − '+c+' = x + '+2*h+', so x = '+(c+2*h)+'. Multiply by '+(d+1)+'.',adv,[c+2*h,c+h,c-2*h]);
 }
 return out;
}
export function newForm(n){
 return Object.fromEntries(['rw1','rwEasy','rwHard','m1','mEasy','mHard'].map((key,i)=>[key,section(n,i%3,i>=3)]))
}const subjects39=fields.concat(`astronautics|orbital periods|satellites
music history|melodic patterns|scores
archival science|watermarks|manuscripts
ecology|nest densities|colonies
aeronautics|wing profiles|aircraft
hydraulics|flow velocities|channels
agronomy|soil acidity levels|fields
physics|decay rates|isotopes
design history|decorative motifs|vases
railway history|departure times|trains
navigation|route lengths|voyages
statistics|response rates|surveys
printing|ink densities|prints
gardening|root lengths|seedlings
ceramic art|firing temperatures|bowls
hydrogeology|water levels|wells
biology|shell sizes|snails
climate science|ice thickness measurements|glaciers
transport|passenger counts|flights
sociology|population densities|neighborhoods
bibliography|publication dates|books
optics|focal lengths|lenses
economics|production costs|factories
ichthyology|migration paths|fish
photometry|light intensities|lamps
meteorology|pressure readings|weather balloons
linguistics|speech rhythms|dialects
agriculture|fruit weights|apple varieties
civil engineering|pavement widths|streets
volcanology|ash deposits|islands
geography|elevation profiles|mountains
textile history|dye compositions|carpets
natural history|wing patterns|butterflies
logistics|delivery times|shipments
urban studies|tree densities|parks
astronomy|surface temperatures|planets`.split('\n').map(row=>row.split('|')));

// Additional KAISER forms 39–68. Keep earlier seeds stable for retakes.
const lex39=`nuanced|distinguished several shades of meaning that earlier critics had treated as identical|simplistic|incoherent|unrelated
speculative|rested on conjecture that no surviving document could verify|conclusive|indisputable|definitive
impartial|gave equal weight to evidence on both sides despite pressure to favor one|biased|partisan|one-sided
succinct|conveyed the entire argument in just twelve words|verbose|lengthy|rambling
innovative|introduced a method that nobody in the field had tried before|conventional|routine|derivative
comprehensive|covered every known case, including the rarest exceptions|incomplete|selective|fragmentary
misleading|gave the impression of a trend where the full data showed none|accurate|faithful|reliable
provisional|was intended to stand only until new findings became available|permanent|irrevocable|final
contentious|provoked a heated dispute among the reviewers|uncontroversial|unanimously accepted|undisputed
repetitive|returned to the same point in nearly identical language on every page|varied|diverse|unpredictable
counterintuitive|ran directly against what even experienced observers expected|predictable|obvious|unsurprising
persuasive|convinced even the most skeptical members of the panel|unconvincing|irrelevant|incomprehensible
ambiguous|could be interpreted in two mutually exclusive ways|explicit|unequivocal|unmistakable
chronological|arranged the events strictly in the order in which they occurred|alphabetical|random|geographical
inconclusive|left the central question unresolved after years of investigation|decisive|definitive|irrefutable
accessible|made complex ideas understandable even to first-time readers|impenetrable|obscure|bewildering
empirical|relied entirely on direct observations and measurements|hypothetical|imaginary|speculative
meticulous|documented even the slightest differences with extraordinary care|careless|haphazard|sloppy
pioneering|established an entirely new line of inquiry|imitative|conventional|derivative
retrospective|looked back on a project completed decades earlier|predictive|forward-looking|prospective
inconsistent|endorsed a principle in one chapter and rejected it in the next|uniform|coherent|self-consistent
anonymous|appeared with no indication of who had written it|signed|attributed|credited
skeptical|questioned whether any evidence supported the widely accepted claim|credulous|uncritical|trusting
interdisciplinary|combined methods from history, physics, and anthropology|narrowly specialized|confined to one discipline|restricted to physics
prescriptive|specified exactly what future researchers should do at every stage|purely descriptive|noncommittal|indifferent
redundant|added nothing beyond what another document already stated|indispensable|essential|unprecedented
unorthodox|deliberately departed from every established convention in the field|customary|traditional|standard
balanced|devoted as much attention to the weaknesses as to the strengths|one-sided|partial|biased
hypothetical|described an imagined situation solely to explore what might happen|factual|documentary|observational
fragmentary|survived only in scattered pieces with entire sections missing|intact|complete|unbroken`.split('\n').map(row=>row.split('|'));
function form39(n){
 function module(t,math){
 const k=3*n+t,d=[1,0,2][t],out=[];
 let seed=7744+123*k+(math?42:0);
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
 function add(topic,prompt,answer,wrong,explanation){
 const options=wrong?shuffle([...new Set([answer,...wrong].map(String))].slice(0,4),random):null;
 if(options&&options.length!==4)throw Error(prompt);
 out.push({topic,prompt,options,answer:String(answer),explanation});
 }
 if(!math)for(let i=0;i<27;i++){
 const [f,x,y]=subjects39[(k+13*i)%90],a=authors[(k+5*i+Math.floor(k/54)*19)%54],b=authors[(k+5*i+13)%54],z=k+12+i,Y=1910+k;
 const q=(p,r,w,e,topic='Information and Ideas')=>add(topic,p,r,w,e);
 const g=(p,r,w,e)=>q(p+' Which choice completes the text so that it conforms to the conventions of Standard English?',r,w,e,'Standard English Conventions');
 const tr=(p,r,w,e)=>q(p+' Which choice completes the text with the most logical transition?',r,w,e,'Expression of Ideas');
 const craft='Craft and Structure';
 if(i<4){
 const [word,hint,...wrong]=lex39[(n+7*i+11*t)%30];
 let noun=['report','essay','review','account'][i];
 const subject=a+'’s '+(n>=30?String(1835+k)+' ':'')+noun+' on '+x;
 q([subject+' was described as _____ because it '+hint+'.','One feature of '+subject+' stood out: it '+hint+'. The editor thus characterized the '+noun+' as _____.','Reviewers called '+subject+' _____. In particular, they noted that it '+hint+'.','In discussing '+f+', '+b+' used '+subject+' as an example of a _____ publication: it '+hint+'.'][i]+' Which choice completes the text with the most logical and precise word?',word,wrong,'The detail “'+hint+'” explains why the '+noun+' is best described as '+word+'.',craft);continue}
 if(n>=30){
 const date=1925+(k-90);
 const city=['Lima','Seoul','Tashkent','Cairo','Vienna','Tokyo','Kyoto','Oslo','Accra','Riga','Prague','Delhi'][Math.floor((k-90)/8)];
 switch(i){
 case 4:q('A review of '+a+'’s book on '+f+' says that the second chapter “bridges the gap between abstract principles and their use in '+city+' by following a single project from start to finish.” As used in the review, what does “bridges” most nearly mean?','Connects the two sides of',['Measures the width of','Calls attention away from','Makes larger'],'The chapter links the principles to a practical application through one example.',craft);continue;
 case 5:q('Before describing an experiment involving '+x+', '+a+' outlines a prediction made in '+date+'. The next paragraph presents observations that contradict that prediction. The closing section proposes a revised explanation. What function does the prediction serve?','It establishes an expectation that the observations call into question.',['It summarizes the revised explanation.','It identifies a flaw in the recording equipment.','It confirms that the observations were anticipated.'],'The prediction supplies the point of comparison for the surprising results.',craft);continue;
 case 6:q('Text 1: In '+city+', '+a+' argues that a guide to '+y+' should group entries by geographic origin so that readers can easily explore regional variation.\nText 2: '+b+' observes that many entries have uncertain origins. A geographic index would be useful, but making location the sole organizing principle would leave these entries hard to find.\nOn which point would the authors most likely agree?','A way to find entries by region would be useful.',['Every entry has a known origin.','Readers are uninterested in location.','A geographic index should be the only way to locate entries.'],'The first author recommends geographic organization, and the second accepts the value of a geographic index.',craft);continue;
 case 7:q('In '+date+', '+a+' left '+city+' carrying a notebook full of sketches of '+y+'. At each stop, the artist opened it to a blank page, then turned back to the first drawing. By the end of the journey the paper around that drawing was soft with use, but the empty pages were still white. Which claim is best supported?','The artist repeatedly revisited an earlier work without adding new drawings.',['The artist finished a new drawing at each stop.','The notebook was lost shortly after departure.','The artist erased every sketch.'],'The worn page and untouched blank pages contrast repeated viewing with a lack of new drawings.');continue;
 case 8:q('A '+date+' inventory in '+city+' listed '+z+' records of '+x+'. A later inventory listed twice as many. The original inventory counted each bound volume once, whereas the later one counted individual entries within volumes. What must be established before using these totals to estimate growth?','How many records the original collection contained under the later counting method',['How far the archive is from the city center','Whether both inventories used identical paper','Which inventory took longer to write'],'The two totals measure different units. A common counting rule is needed.');continue;
 case 9:q(a+' suspects that readers in '+city+' remember information about '+x+' better if they draw a diagram while studying. Which design would best test this hypothesis?','Randomly assign readers to study the same material for equal time with or without drawing, then give the same recall test.',['Compare the drawing skills of two professional artists.','Ask readers who like diagrams whether they prefer short books.','Give only the drawing group extra time and easier questions.'],'Random assignment and equal conditions isolate the effect of drawing.');continue;
 case 10:case 11:{
 const gain=3+(k%7)+d,delta=2+(k%4);
 q('Entries with complete descriptions of '+y+' in '+city+'\nCollection | '+date+' | '+(date+1)+'\nA | '+z+' | '+(z+gain)+'\nB | '+(z-delta)+' | '+(z+gain)+'\nC | '+(z+2)+' | '+(z+3)+'\nWhich statement is supported by the table?',i===10?'A and B ended with equal counts despite starting with different counts.':'B gained '+delta+' more entries than A did.',['C gained more entries than B.','A finished with fewer entries than B.','B started with more entries than A.'],'A gained '+gain+', B gained '+(gain+delta)+', and C gained 1. A and B both ended at '+(z+gain)+'.');continue}
 case 12:q('In a survey of '+z+' visitors leaving an exhibition on '+f+' in '+city+', most said they wanted more exhibitions on the topic. The curator concluded that most city residents shared that preference. What is the main limitation of this inference?','People who chose to visit may be more interested in the topic than residents overall.',['The exhibition was open to the public.','The survey was conducted in the same city.','The curator asked about future events.'],'A sample drawn only from attendees can overrepresent people already interested.');continue;
 case 13:q('Researchers studying '+x+' in '+city+' obtained conflicting results using instruments calibrated against different standards. Once the team recalibrated the instruments against a common standard, the readings converged. This finding most directly suggests that _____.','calibration differences contributed to the disagreement.',['the instruments could never yield comparable results.','the observations must all have been fabricated.','the common standard increased disagreement.'],'Changing only calibration reduced the discrepancy.');continue;
 case 14:g('Neither the '+date+' survey of '+y+' nor the two more recent studies _____ an account of the selection process.','include',['includes','has included','is including'],'The nearer subject studies is plural, so include agrees.');continue;
 case 15:g('By the time the '+city+' archive opened in '+date+', '+a+' _____ a decade studying '+x+'.','had already spent',['will spend','has already spent','spends'],'The past perfect locates the decade of work before the past opening.');continue;
 case 16:g('Hoping to learn more about '+x+' in '+city+', _____ the original field notebooks.',a+' consulted',['the notebooks contained','it was necessary for','the discovery of'],'The opening phrase describes a person who hoped to learn more.');continue;
 case 17:g('The '+date+' catalog of '+y+' is incomplete_____ it is still the only record of several examples.','; nevertheless,',[', nevertheless,',' nevertheless,','; nevertheless;'],'Two independent clauses are joined with a semicolon. Nevertheless takes a following comma.');continue;
 case 18:g('The '+city+' team studying '+x+' relied on a single source_____ a notebook dated '+date+'.',':',[';',', and',' because'],'The complete statement introduces a specific example of the source.');continue;
 case 19:g('Two historians examined the '+date+' archive of '+y+'. The _____ independent reports reached the same conclusion.','historians’',['historian’s','historians','historians’s'],'Both historians wrote reports, so the plural possessive takes a final apostrophe.');continue;
 case 20:g('The guide to '+x+' that '+a+' prepared in '+date+'—together with its accompanying maps_____ now in the library.','—is',['—are',', is',' are'],'The dash closes the interruption. The singular guide controls the verb.');continue;
 case 21:g('In '+date+', '+a+' proposed collecting examples of '+y+', recording their origins, and _____ the results in '+city+'.','presenting',['presented','to present','presents'],'Collecting, recording, and presenting are parallel gerunds.');continue;
 case 22:tr('The '+date+' study of '+x+' relied on just one location in '+city+'. _____ the follow-up covered dozens of sites in six countries.','By contrast,',['For example,','Likewise,','In other words,'],'The studies differ sharply in geographic scope.');continue;
 case 23:tr('All the images of '+y+' in the '+date+' catalog had lost their labels. _____ matching them with the correct descriptions took months.','As a result,',['Conversely,','For instance,','Even so,'],'The missing labels caused the delay.');continue;
 case 24:tr('In '+date+', one team in '+city+' measured '+x+'. _____ another team was independently recording the same information elsewhere during that very period.','Meanwhile,',['Subsequently,','Previously,','Consequently,'],'The teams worked at the same time.');continue;
 case 25:case 26:{
 const diff=5+(k%13);
 q('A student has taken these notes:\n• In '+date+', '+a+' organized a symposium on '+f+' in '+city+'.\n• '+z+' people attended in person.\n• '+(z+diff)+' people attended a second symposium the following year.\n• Both events featured a public lecture.\nWhich choice most effectively '+(i===25?'identifies a feature common to the two events?':'compares attendance using a numerical difference?'),i===25?'Each symposium included a public lecture.':'Attendance increased by '+diff+' people from the first symposium to the second.',[a+' organized the first symposium.',city+' hosted the first symposium in '+date+'.',i===25?'The second symposium attracted more people.':'Both events had public lectures.'],i===25?'A public lecture was part of both programs.':'Subtract '+z+' from '+(z+diff)+' to find the increase.','Expression of Ideas');continue}
 }
 }
 switch(i){
 case 4:q('“We must temper our enthusiasm for the new archive,” writes '+a+' in a survey of '+f+'. “Many records have yet to be checked against the originals.” As used in the text, what does “temper” most nearly mean?','Moderate',['Provoke','Harden','Express'],'The unchecked records give a reason to limit enthusiasm.',craft);break;
 case 5:q('An exhibit on '+x+' opens with a wall of apparently identical diagrams. Only after visitors have passed the wall do they encounter a key explaining the tiny differences. On the way out, visitors must pass the wall again. What is the most likely purpose of arranging the exhibit this way?','To let visitors reconsider a first impression using knowledge gained later',['To prevent visitors from seeing the diagrams twice','To establish that the key is inaccurate','To demonstrate that the diagrams have no differences'],'The return trip allows an informed second look at the same display.',craft);break;
 case 6:q('Text 1: '+a+' maintains that digitizing records of '+y+' will allow researchers far from the archive to inspect details previously visible only in person.\nText 2: '+b+' welcomes remote access but notes that the current scans omit handwritten comments on the backs of the records.\nHow would '+b+' most likely respond to '+a+'?','By pointing out a limitation of the current scans while accepting the benefit of remote access',['By denying that distance affects access','By recommending that all scanning cease','By claiming that handwritten comments are available online'],'Text 2 welcomes access but identifies details the scans leave out.',craft);break;
 case 7:q('At closing time, '+a+' stood beside the exhibit on '+f+'. The guest book was open to a page of generous praise. Yet it was a penciled question in the margin that the curator carefully copied into a notebook before turning off the lights. Which inference is best supported?','The question was of particular interest to the curator.',['The curator intended to erase the praise.','The exhibit had attracted only one visitor.','The curator had written every entry.'],'Copying the question signals particular interest, without establishing why.');break;
 case 8:q('While preparing a history of '+f+', '+a+' found '+z+' letters in a folder labeled '+Y+'. Several described events that occurred a decade later. The label, it turned out, recorded when the folder was created. Which conclusion follows?','The folder label alone cannot establish the date of each letter.',['All the letters were written in '+Y+'.','Every letter describes the same event.','The folder was created after all the letters were written.'],'A folder can receive additional documents after its creation.');break;
 case 9:q(a+' hypothesizes that adding short definitions to a guide to '+x+' improves comprehension among beginners. Which finding from a randomized trial would most directly support the hypothesis?','Beginners given the revised guide scored higher on the same comprehension quiz than beginners given the original.',['Experts already knew most of the terms.','Most beginners preferred the original cover design.','The revised guide was several pages longer.'],'The trial compares the target readers on the outcome in question.');break;
 case 10:case 11:{
 const v=z+4+d,w=z+9+d;
 q('Verified records of '+y+'\nArchive | Before review | After review\nEast | '+z+' | '+v+'\nWest | '+(z-3)+' | '+w+'\nNorth | '+(z+6)+' | '+(z+7)+'\nWhich choice best supports the claim that '+(i===10?'the archive with the fewest verified records initially ended with the most?':'East gained more records than North but fewer than West?'),i===10?'West rose from '+(z-3)+' to '+w+', overtaking both other archives.':'East gained '+(4+d)+', compared with 1 for North and '+(12+d)+' for West.',['North had the largest increase.','West ended with fewer verified records than East.','East and North each gained one record.'],'Subtracting the starting counts gives gains of '+(4+d)+', '+(12+d)+', and 1 for East, West, and North respectively. West finished with '+w+'.');break}
 case 12:q('Students who voluntarily attended a workshop on '+f+' earned higher scores on a final assessment than those who did not attend. '+a+' attributes the difference entirely to the workshop. Which finding most directly weakens that interpretation?','Before the workshop, attendees already outscored nonattendees by a similar margin.',['The assessment was graded anonymously.','All students received the same test.','Attendees used the same classroom.'],'A preexisting difference offers another explanation for the final gap.');break;
 case 13:q('A database of '+y+' lists each example under its current name. Older reports often use names that have since changed. After '+a+' added a searchable list of former names, users retrieved more reports even though no reports had been added. This suggests that _____.','some existing reports had been difficult to locate using only current names.',['the database had acquired more reports.','all current names were incorrect.','older reports had been removed.'],'The change affected discoverability while the collection stayed the same.');break;
 case 14:if(d===2)g('What the surviving notes about '+x+' reveal _____ that the original classification was revised twice.','is',['are','have been','were'],'The whole clause beginning with What is the singular subject.');else g('Each of the diagrams depicting '+x+' _____ a separate caption in the current edition.','has',['have','having','are having'],'Each is singular regardless of the plural diagrams.');break;
 case 15:g('In '+Y+', '+a+' _____ a survey of '+y+' that remains influential today.','published',['publishes','will publish','has published'],'A completed action in a specified past year takes the simple past.');break;
 case 16:g('After examining '+z+' reports on '+x+', _____ several discrepancies in the dates.',a+' noticed',['several dates revealed','there appeared','the discovery was'],'The researcher is the logical subject of examining and noticed.');break;
 case 17:g('The archive founded in '+Y+' contains hundreds of documents on '+f+'_____ only a handful have been translated.','; however,',[', however,',' however,','; however;'],'A semicolon joins complete clauses, and a comma follows the introductory adverb.');break;
 case 18:g(a+' identified one obstacle to studying '+x+'_____ the absence of reliable dates.',':',[';',', and',' because'],'A colon after the independent clause introduces the obstacle.');break;
 case 19:g('Three laboratories examined the same records of '+y+'. All three _____ findings were published together.','laboratories’',['laboratory’s','laboratories','laboratories’s'],'The plural laboratories takes a final apostrophe to show possession.');break;
 case 20:g('The index to the collection of '+y+'—compiled over '+(d+2)+' years by '+a+'_____ now available online.','—is',['—are',', is',' are'],'The second dash closes the aside and the singular index takes is.');break;
 case 21:g('The grant enabled '+a+' to catalog the records of '+x+', photograph the originals, and _____ the images online.','publish',['publishing','published','publishes'],'Catalog, photograph, and publish share the same infinitive marker to.');break;
 case 22:tr('The new guide to '+f+' by '+a+', published in '+Y+', is half as long as its predecessor. _____ it covers twice as many topics.','Nevertheless,',['As a result,','For example,','Similarly,'],'The greater coverage is unexpected given the shorter length.');break;
 case 23:tr('The records of '+x+' were stored on a damaged drive with no backup. _____ when the drive failed completely, the team had to repeat the measurements.','Consequently,',['In contrast,','Likewise,','Even so,'],'The absence of a backup explains the need to repeat the work.');break;
 case 24:tr(a+' used a variety of techniques to make the exhibition about '+y+' accessible to visitors with limited vision. _____ the exhibition included audio descriptions of every image.','For instance,',['Instead,','On the contrary,','Regardless,'],'Audio descriptions are a specific example of an accessibility technique.');break;
 case 25:case 26:{
 const first=i===25;
 q('A student has taken these notes:\n• '+a+' opened a traveling exhibition on '+f+' in '+Y+'.\n• The first venue received '+z*100+' visitors.\n• The second received '+(z+6)*100+' visitors.\n• Admission was free at both venues.\nWhich choice most effectively '+(first?'emphasizes a similarity between the venues?':'quantifies the difference in attendance between the venues?'),first?'Neither venue charged visitors for admission.':'The second venue attracted 600 more visitors than the first.',[a+' opened the exhibition in '+Y+'.','The exhibition focused on '+f+'.',first?'The second venue attracted more visitors.':'Admission was free at both venues.'],first?'Free admission is a feature shared by both venues.':(z+6)*100+' minus '+z*100+' equals 600.','Expression of Ideas');break}
 }
 }
 else {
 const c=k+13,u=5+Math.floor(random()*12),v=3+Math.floor(random()*8),h=2+Math.floor(random()*5),j=2+d;
 const A='Advanced Math',P='Problem-Solving and Data Analysis',G='Geometry and Trigonometry',L='Algebra';
 function m(topic,p,z,e,...w){
 const write=[2,7,11,16,20].includes(out.length);
 add(topic,p,z,write?null:[...w,z+1,z-1,z+h,z+v,z-2,z+3].filter(x=>x!==z),e);
 }
 if(n>=30){
 const a=k-70,b=v+h,r=3+d;
 m(L,'An internet plan costs $'+v+' per month plus a setup fee of $'+a+'. Which amount, in dollars, is the total cost for '+r+' months?',a+v*r,'Add one setup fee to '+r+' monthly payments.',v*r,(a+v)*r,a+v);
 m(P,'A shop sells '+a+' boxes of '+v+' pencils each. If each pencil costs '+h+' cents, how many cents do all the pencils cost?',a*v*h,'Multiply boxes by pencils per box and then by cents per pencil.',a*v,a*h,a*(v+h));
 m(L,'If '+h+'(x − '+a+') = '+(v*h)+', what is '+r+'x?',r*(a+v),'Divide by '+h+', add '+a+', and multiply by '+r+'.');
 m(A,'For f(x) = x² − '+a+'x + '+v+', what is f('+(a+h)+')?',(a+h)*h+v,'Rewrite f(x) as x(x − '+a+') + '+v+'. The difference in parentheses equals '+h+'.',(a+h)*h-v,a*h+v,h*h+v);
 m(G,'A rectangle has diagonal '+5*a+' and width '+3*a+'. What is its perimeter?',14*a,'The missing side is '+4*a+' by the Pythagorean theorem. Double the sum of the sides.',7*a,12*a*a,16*a);
 m(L,'If y = '+h+'x + '+a+' and y = '+(h+v)+'x − '+(v*u)+', what is the value of '+v+'x?',a+v*u,'Set the expressions for y equal and collect the x terms.',a-v*u,a+u,a*v);
 m(P,'A school club had '+20*a+' members. Its membership increased by '+5*v+'%. How many members did it gain?',a*v,'Multiply '+20*a+' by '+5*v+'/100.',a*(20+v),a*5*v,a*(20-v));
 m(A,'If 2^(x − '+a+') = '+2**r+', what is x?',a+r,'The right side equals 2^'+r+'. Thus x − '+a+' = '+r+'.');
 m(L,'A van can carry at most '+(a*v+h)+' kilograms. The driver loads '+h+' kilograms of tools. What is the maximum number of '+v+'-kilogram crates that can also be loaded?',a,'Subtract the weight of the tools and divide by the mass of one crate.',a-1,a+1,a*v);
 m(A,'A parabola has equation y = '+h+'(x − '+a+')² − '+h*v*v+'. What is the smaller x-intercept’s x-coordinate?',a-v,'Set y equal to zero. The two solutions are '+a+' ± '+v+'.',a+v,a,a-v*v);
 m(P,'A jar contains '+a+' blue, '+u+' red, and '+h+' green marbles. One green marble is removed. What is the probability that a marble drawn at random from those remaining is green?',(h-1)+'/'+(a+u+h-1),'There are '+(h-1)+' green marbles among '+(a+u+h-1)+' remaining marbles.',h+'/'+(a+u+h),(h-1)+'/'+(a+u+h),h+'/'+(a+u+h-1));
 m(G,'A cone has radius '+r+' and height '+3*a+'. Its volume is kπ. What is k?',a*r*r,'Use V = πr²h/3. The height divided by 3 is '+a+'.');
 m(L,'A line parallel to '+h+'x + y = '+a+' passes through ('+v+', '+a+'). What is its y-intercept?',a+h*v,'Both lines have slope −'+h+'. Substitute the point to find the intercept.',a-h*v,a,v+h);
 m(A,'If g(x) = '+v+'x − '+a+' and f(x) = '+h+'x + '+a+', what is f(g('+r+'))?',h*(v*r-a)+a,'First g('+r+') = '+(v*r-a)+'. Multiply this by '+h+' and add '+a+'.',v*(h*r+a)-a,v*r-a,h*v*r+a);
 m(P,'The mean of '+v+' observations is '+a+'. After one observation equal to '+(a+(v-1)*h)+' is removed, what is the new mean?',a-h,'Subtract the removed observation from '+v*a+' and divide by '+(v-1)+'.',a+h,a,a-(v-1)*h);
 m(A,'For x > 0, the equation √(x + '+(a*a-v)+') = '+a+' has which solution?',v,'Squaring yields x + '+(a*a-v)+' = '+a*a+'.',a*a-v,a,v*v);
 m(L,'For what value of b is '+v+'('+h+'x + '+a+') = '+v*h+'x + b true for every real x?',v*a,'Distribute '+v+' to both terms and match the constants.');
 m(G,'The circle (x − '+a+')² + (y + '+v+')² = '+h*h+' is translated '+r+' units left. What is the greatest x-coordinate on the translated circle?',a-r+h,'The new center has x-coordinate '+(a-r)+'. Add radius '+h+'.',a+r+h,a-r-h,a-r);
 m(A,'The equation x² − '+(a+h)+'x + '+a*h+' = 0 has roots s and t. What is 1/s + 1/t?',(a+h)+'/'+(a*h),'Use (s + t)/(st). The sum is '+(a+h)+' and the product is '+a*h+'.',(a*h)+'/'+(a+h),(a-h)+'/'+(a*h),'1/'+(a+h));
 m(L,'A company sells a product for $'+b+' per unit. Each unit costs $'+v+' to produce. Fixed costs are $'+(a*h)+'. How many units must it sell for a profit of $'+u*h+'?',a+u,'Each unit contributes $'+h+'. Add the fixed cost to the desired profit and divide by '+h+'.',a,u,a+u*h);
 m(A,'The minimum value of x² − '+2*a+'x + c is '+v+'. What is c?',a*a+v,'Completing the square gives (x − '+a+')² + c − '+a*a+'. Set the constant remainder equal to '+v+'.');
 if(d===2)m(G,'An isosceles triangle has equal sides of length '+5*a+' and a base of length '+6*a+'. What is the area?',12*a*a,'Bisecting the base gives a right triangle with height '+4*a+'. Multiply this height by half the base.',24*a*a,15*a*a,6*a*a);
 else m(G,'A square has area '+a*a+'. The side length is increased by '+v+'. By how much does the area increase?',2*a*v+v*v,'Subtract the old area from ('+a+' + '+v+')².',v*v,2*a*v,(a+v)**2);
 } else {
 if(d===2)m(L,'A tank initially contains '+c*v+' liters. Water enters at '+u+' liters per minute and leaves at '+(u+v)+' liters per minute. After how many minutes will only '+v*h+' liters remain?',c-h,'The net loss is '+v+' liters per minute. Divide the difference in volumes by this rate.',c,c+h,v*h);
 else m(L,'The function L(t) = '+c*u+' − '+u+'t gives the length of ribbon remaining after t identical pieces are cut. How many pieces can be cut before all the ribbon is used, including the final piece?',c,'Set the remaining length equal to zero and divide '+c*u+' by '+u+'.',u,c*u,c-1);
 m(P,'A map uses a scale of 1 centimeter to '+v+' kilometers. Two towns are '+c+' centimeters apart on the map. What is their actual distance in meters?',1000*c*v,'Multiply the map distance by '+v+' and then convert kilometers to meters.',c*v,100*c*v,1000*c);
 m(L,'If (x + '+c+')/'+v+' = '+(c+h)+', what is x?',v*(c+h)-c,'Multiply both sides by '+v+' and subtract '+c+'.');
 m(A,'For p(x) = '+h+'x² + '+c+'x − '+u+', what is p(−'+v+')?',h*v*v-c*v-u,'The squared term is positive, but the linear term is negative. Compute '+h*v*v+' − '+c*v+' − '+u+'.',h*v*v+c*v-u,h*v*v-c*v+u,-h*v*v-c*v-u);
 m(G,'An arc of a circle with radius '+c+' has a central angle of '+(90*(j-1))+' degrees. If its length is aπ, what is a?',c*(j-1)/2,'Multiply 2πr by the fraction '+(j-1)+'/4 of a turn.',2*c,c*j,4*c);
 m(L,'A line passes through (−'+v+', '+(c-h*v)+') and ('+u+', '+(c+h*u)+'). What is its y-intercept?',c,'The slope is '+h+'. Substitute either point into y = '+h+'x + b to obtain b = '+c+'.',h,c-h*v,c+h*u);
 if(d===2)m(P,'A store marks an item up by 25% and then discounts the marked price by 20%. If the final price is $'+c*10+', what was the price before the markup?',c*10,'The factors 1.25 and 0.80 multiply to 1. The price returns to its starting value.',c*8,c*12.5,c*10.5);
 else m(P,'A jacket costs $'+c*10+' before a '+v*5+'% discount. What is the sale price in dollars?',c*10-c*v/2,'Subtract the discount of $'+c*v/2+' from $'+c*10+'.',c*v/2,c*10+c*v/2,c*10);
 if(d===2)m(A,'The solutions of x² − '+(c+v)+'x + '+c*v+' = 0 are r and s. What is r² + s²?',c*c+v*v,'Use (r + s)² − 2rs, with sum '+(c+v)+' and product '+c*v+'.');
 else m(A,'For the equation (x − '+c+')(x + '+v+') = 0, what is the sum of the two solutions?',c-v,'The factors give roots '+c+' and −'+v+'.');
 m(L,'A theater sold '+(c+u)+' tickets. Adult tickets cost $'+(v+h)+' and student tickets cost $'+v+'. Revenue was $'+((v+h)*u+v*c)+'. How many student tickets were sold?',c,'If every ticket were an adult ticket, revenue would be $'+(v+h)*(c+u)+'. Divide the shortfall by the $'+h+' price difference.',u,c+u,c-u);
 m(A,'An amount of '+c*100+' grams falls by 50% every '+u+' days. How many grams remain after '+j*u+' days?',c*100/2**j,'Divide by 2 once per interval, for '+j+' intervals.',c*100/2**(j-1),c*100/2**(j+1),c*100);
 m(P,'A box contains '+c+' green tiles, '+u+' white tiles, and '+v+' blue tiles. A tile selected at random is known not to be white. What is the probability that it is blue?',v+'/'+(c+v),'Exclude the white tiles. Of the '+(c+v)+' eligible tiles, '+v+' are blue.',v+'/'+(c+u+v),c+'/'+(c+v),v+'/'+(c+u+v+1));
 m(G,'Two similar triangles have corresponding side lengths '+c+' and '+c*j+'. The smaller triangle has area '+(c+v)+'. What is the area of the larger triangle?',(c+v)*j*j,'The scale factor is '+j+', so multiply the smaller area by '+j*j+'.');
 m(L,'What is the greatest integer x satisfying '+c+' − '+v+'x ≥ '+(c-v*h)+'?',h,'Subtract '+c+' and divide by −'+v+', reversing the inequality to get x ≤ '+h+'.',-h,v*h,h+1);
 m(A,'The graph of f(x) = (x + '+c+')² − '+u+' is shifted '+h+' units right and '+v+' units down. What is the x-coordinate of the new vertex?',h-c,'The original x-coordinate is −'+c+'. Moving right adds '+h+'.',-c-h,c+h,-u-v);
 m(P,'One group of '+c+' people has a mean score of '+u+'. A second group of '+2*c+' people has a mean score of '+(u+3*h)+'. What is the combined mean?',u+2*h,'The second group has twice the weight. Divide '+(u+2*(u+3*h))+' by 3.',u+h,u+1.5*h,u+3*h);
 m(A,'If x is positive and √('+v+'x + '+(c*c)+') = '+(c+v)+', what is x?',2*c+v,'Square both sides, subtract '+c*c+', then divide by '+v+'.',c+v,2*c-v,(c+v)**2);
 m(L,'The equations '+h+'x − '+v+'y = '+c+' and '+h*u+'x − '+v*u+'y = b have infinitely many solutions. What is b?',c*u,'Multiply every term in the first equation by '+u+' to match the second.');
 m(G,'A right circular cylinder has radius '+v+' and height '+c+'. If its total surface area, including both bases, is bπ, what is b?',2*v*(v+c),'Add the two bases and the lateral area: 2r² + 2rh = '+2*v*(v+c)+' after factoring out π.',v*v*c,2*v*c,v*v+2*v*c);
 if(d===2)m(A,'The graph of y = x² + bx + '+(c*c+v)+' is tangent to y = '+v+'. If b is negative, what is b?',-2*c,'At tangency the discriminant is zero, so b² = 4('+c*c+'). Choose the negative root.',2*c,-c,c);
 else m(A,'The polynomial x² + bx + '+c*v+' has a factor of x + '+c+'. What is b?',c+v,'The other factor must be x + '+v+'. The linear coefficient is the sum of the constants.',-c-v,c-v,c*v);
 m(L,'In the xy-plane, y = '+v+'x + '+c+' intersects y = '+(v+h)+'x − '+(h*u)+' at a point with x-coordinate p. What is '+h+'p?',c+h*u,'Set the expressions equal. The difference in slopes is '+h+', so '+h+'p = '+c+' + '+h*u+'.',c-h*u,c+u,h*(c+u));
 m(A,'A quadratic function has zeros '+(c-h)+' and '+(c+h)+'. Its value at x = '+c+' is −'+v*h*h+'. What is its leading coefficient?',v,'At the midpoint, the product of the two linear factors is −'+h*h+'. Divide the function value by that product.');
 if(d===2)m(G,'In right triangle ABC, angle C measures 90° and tan A = '+3*c+'/'+4*c+'. If AB = '+5*c+', what is the distance from C to the midpoint of AB?',2.5*c,'The midpoint of the hypotenuse is equidistant from all three vertices, so the distance is half of '+5*c+'.',3*c,4*c,5*c);
 else m(G,'In right triangle ABC, C is the right angle, AB = '+5*c+', and sin A = 3/5. What is AC?',4*c,'The adjacent leg is 4/5 of the hypotenuse by the 3–4–5 ratio.',3*c,5*c,2*c);
 }
 }
 return out;
 }
 return Object.fromEntries(['rw1','rwEasy','rwHard','m1','mEasy','mHard'].map((key,i)=>[key,module(i%3,i>=3)]));
}
