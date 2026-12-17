// Original KAISER synthetic practice material; not drawn from real exam forms.
// All experiments, data and characters below are fictional.
const I='Information and Ideas',C='Craft and Structure',E='Expression of Ideas',G='Standard English Conventions';
const A='Algebra',F='Advanced Math',D='Problem-Solving and Data Analysis',T='Geometry and Trigonometry';
function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296}
function shuffle(a,r){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const pick=(a,r)=>a[Math.floor(r()*a.length)];
const int=(r,a,b)=>a+Math.floor(r()*(b-a+1));
const mc=(prompt,answer,wrong,explanation,topic,r)=>({prompt,answer,options:shuffle([answer,...wrong],r),explanation,topic});
const settings=[
['orchards','wild bees','flower visits','native flowering strips','fruit production'],
['ceramic studios','clay samples','surface cracks','slower cooling','durability'],
['city bus networks','commuters','waiting time','more frequent service','ridership'],
['salt marshes','seedlings','leaf growth','freshwater channels','plant survival'],
['libraries','readers','book loans','new shelving labels','accessibility'],
['coral nurseries','coral fragments','growth rates','adjusted shading','reef restoration'],
['radio observatories','receivers','signal quality','shielding','measurement accuracy'],
['theater companies','audiences','ticket purchases','flexible scheduling','attendance'],
['mountain trails','hikers','path erosion','drainage channels','trail preservation'],
['greenhouses','tomato plants','leaf area','timed lighting','crop yield'],
['music schools','students','pitch accuracy','spaced rehearsal','performance'],
['urban parks','visitors','walking duration','shade trees','comfort'],
['robotics laboratories','mobile robots','navigation errors','sensor calibration','reliability'],
['paper archives','documents','surface damage','humidity regulation','preservation'],
['river crossings','fish','upstream movement','passage ramps','migration'],
['language classrooms','learners','word recall','retrieval practice','retention'],
['aquariums','fish tanks','water clarity','filter adjustment','water quality'],
['bike networks','cyclists','journey time','protected lanes','mobility'],
['woodworking shops','panels','warping','controlled drying','product stability'],
['wetland reserves','birds','nesting activity','restored reed beds','breeding success'],
['textile workshops','fabric samples','color retention','new dye treatment','quality'],
['museum galleries','visitors','viewing time','revised display labels','engagement'],
['coastal villages','water tanks','water loss','covered storage','water conservation'],
['printing facilities','pages','ink coverage','roller adjustment','print quality'],
['desert gardens','cacti','root growth','reduced irrigation','plant health'],
['computer labs','servers','response time','caching','system efficiency'],
['community kitchens','meals','food waste','portion planning','resource efficiency'],
['fish farms','trout','feeding activity','oxygen adjustment','animal health'],
['wind farms','turbines','power output','blade alignment','energy production'],
['dance studios','dancers','timing errors','rhythm exercises','coordination'],
['forest nurseries','saplings','stem height','mulching','tree establishment'],
['training centers','apprentices','task errors','practice sessions','skill development'],
['coffee farms','coffee plants','bean quality','shade management','harvest quality'],
['railway stations','passengers','boarding time','platform signs','travel efficiency'],
['sports clubs','players','passing accuracy','targeted drills','team performance'],
['acoustic laboratories','microphones','signal distortion','sound insulation','recording quality'],
['planetariums','students','concept recall','interactive displays','understanding'],
['packaging facilities','boxes','compression resistance','folding changes','package strength'],
['dairy laboratories','samples','temperature variation','insulated transport','sample stability'],
['historical districts','buildings','wall moisture','improved ventilation','conservation'],
['beach reserves','shorebirds','foraging activity','restricted foot traffic','habitat protection'],
['marketplaces','vendors','unsold stock','demand forecasts','inventory efficiency'],
['art schools','students','color matching','guided observation','artistic precision'],
['research vessels','instruments','reading variation','stabilized mounts','data quality'],
['botanical gardens','rare plants','germination rates','temperature controls','propagation'],
['city sidewalks','pedestrians','crossing time','signal adjustments','walkability'],
['science museums','school groups','recall scores','hands-on activities','learning'],
['fruit warehouses','pears','storage loss','ventilation changes','shelf life'],
['bookbinding workshops','books','binding wear','reinforced stitching','durability'],
['astronomy classes','students','identification accuracy','sky maps','recognition'],
['solar farms','panels','electricity output','regular cleaning','energy yield'],
['urban farms','lettuce','fresh weight','nutrient adjustment','production'],
['lake reserves','water samples','sediment levels','vegetated buffers','water clarity'],
['community choirs','singers','rhythmic accuracy','group rehearsal','ensemble precision'],
['boat yards','hull samples','surface wear','protective coatings','material performance'],
['seed banks','seed batches','germination rates','storage adjustment','viability'],
['campus cafeterias','diners','queue length','staggered service','service efficiency'],
['weaving workshops','wool samples','tensile strength','thread alignment','fabric strength'],
['geology laboratories','rock samples','mass measurements','instrument calibration','data consistency'],
['orchid nurseries','orchids','flower counts','humidity adjustment','flowering'],
['sports laboratories','runners','stride variation','feedback sessions','running consistency'],
['film archives','film reels','image deterioration','cold storage','preservation'],
['bridge laboratories','model beams','deflection','reinforced supports','structural stability'],
['nature centers','children','species recognition','field guides','ecological knowledge'],
['shoe workshops','soles','abrasion resistance','material substitution','product life'],
['bread laboratories','loaves','texture consistency','proofing adjustment','baking quality'],
['cave reserves','bats','roosting activity','reduced lighting','habitat conservation'],
['science classrooms','students','test accuracy','worked examples','problem solving'],
['paint studios','pigment samples','fading','UV-filtered lighting','color stability'],
['navigation schools','trainees','mapping errors','route practice','navigation skills'],
['tea farms','tea leaves','leaf quality','harvest timing','product quality'],
['garden centers','potted plants','water use','drip irrigation','resource efficiency'],
['traffic laboratories','vehicles','travel time','signal coordination','traffic flow'],
['local newspapers','readers','article completion','revised headlines','reader engagement'],
['paleontology labs','fossil casts','measurement variation','digital imaging','record accuracy'],
['construction workshops','model walls','heat loss','insulation changes','thermal efficiency'],
['handicraft fairs','visitors','stall visits','layout redesign','participation'],
['meadow reserves','butterflies','flower visits','native planting','pollinator activity'],
['weather stations','sensors','reading drift','protective housing','forecast inputs'],
['photography schools','students','exposure accuracy','practice assignments','technical skill'],
['marine laboratories','algae cultures','growth rates','light adjustment','biomass production']
];
const people=['Mira Chen','Elias Morgan','Amina Rahim','Lena Ortiz','Noah Reed','Sofia Park','Ravi Patel','Maya Silva','Theo Martin','Nora Bell','Iris Khan','Amir Stone','Leila Brooks','Omar Reed'];
function reading(seed,track,contexts){
 const r=rng(seed),hard=track==='hard',easy=track==='easy';
 return contexts.map(([site,unit,metric,change,goal],j)=>{
 const n=people[(seed+j)%people.length],x=int(r,18,42),y=x+int(r,8,16),z=y+int(r,4,7),k=int(r,3,6),a=2*k,b=3*k;
 const q=(p,right,wrong,why,topic)=>mc(p,right,wrong,why,topic,r);
 const h=hard?' In a follow-up, the team also observed that the change had a smaller effect at sites with an already high baseline.':'';
 const study='In a study of '+site+', '+n+' compared '+unit+' exposed to '+change+' with a comparison group.';
 if(hard){
  switch(j){
   case 0:return q(study+' Although the results seemed to favor the intervention, the confidence intervals were wide, and the study had not yet been replicated. Rather than rejecting the conclusion outright or treating it as established fact, '+n+' characterized it as ___. Which choice completes the text with the most logical and precise word?', 'provisional',['incontrovertible','negligible','prescriptive'],'The evidence is not conclusive, so the conclusion is provisional rather than definitely true or false.',C);
   case 1:return q(study+' The researchers attributed the improvement to the intervention until an independent group detected an equivalent pattern in locations that had not adopted it. The second group’s observations ___ the original causal explanation. Which choice is most precise?', 'called into question',['vindicated','elaborated on','presupposed'],'An equivalent pattern without the intervention weakens the claim that the intervention caused it.',C);
   case 2:return q('In '+site+', the relationship between '+metric+' and '+goal+' proved more complicated than '+n+' had expected. The direction of the relationship reversed when the observations were grouped by site rather than pooled. Thus, the apparent overall relationship was partly an ___ of the aggregation procedure. Which choice completes the text most precisely?', 'artifact',['extension','anticipation','indication'],'An artifact is an apparent result produced by a method rather than necessarily by the underlying phenomenon.',C);
   case 3:return q(study+' Subsequent trials yielded markedly different outcomes. '+n+' did not regard those results as a contradiction; instead, the variation suggested that the effect might be ___ on conditions at each site. Which choice completes the text most logically?', 'contingent',['incidental','incompatible','invariant'],'Contingent on means dependent on; varying conditions may explain varying outcomes.',C);
   case 4:return q(study+' Initial findings led the team to expect a direct and uniform relationship between the intervention and '+goal+'. The team subsequently discovered that the largest improvements occurred at sites with limited resources, whereas relatively well-equipped locations showed little change. The researchers therefore proposed that the intervention compensated for existing deficiencies rather than supplying a benefit that all sites needed. Which choice best describes the overall structure?', 'It presents an initial expectation, introduces evidence that complicates it, and offers an explanation for that evidence.',['It discusses competing interventions and demonstrates that both have comparable effects.','It introduces a theoretical explanation, then describes a test that conclusively disproves it.','It documents a uniform benefit and then identifies several unrelated research questions.'],'The passage moves from an expectation of uniformity to varied findings and a resource-based explanation.',C);
   case 6:return q(study+' The researchers initially found that the intervention group scored '+y+' on an index of '+goal+', compared with '+x+' for the control group. However, a reanalysis matching sites with comparable baseline scores found a substantially smaller difference. Which inference is most directly supported?', 'Some of the original difference may have reflected differences that existed before the intervention.',['The reanalysis establishes that the intervention produced no improvement at any site.','The original experiment necessarily underestimated the intervention’s effect.','Matching the sites introduced a new difference that did not exist in the original sample.'],'Reducing baseline differences reduced the observed effect, suggesting the first comparison was partly confounded.',I);
   case 9:return q('A team researching '+site+' recorded an index of '+goal+' for four groups.\nGroup 1: '+x+' before, '+y+' after\nGroup 2: '+y+' before, '+z+' after\nGroup 3: '+a+' before, '+(2*a)+' after\nGroup 4: '+b+' before, '+(b+1)+' after\nWhich group had the greatest proportional increase?', 'Group 3',['Group 1','Group 2','Group 4'],'Group 3 doubled, a 100% increase. Each other group increased by less than its original value.',I);
   case 11:return q(study+' The team found a stronger effect in larger locations. A critic argued that the difference could instead reflect the amount of time each site had used the intervention, since large sites tended to adopt it earlier. Which additional finding would most effectively weaken the critic’s alternative explanation?', 'Among sites that had used the intervention for the same length of time, larger sites still showed a stronger effect.',['Across all locations, earlier adopters tended to have larger staffs.','The intervention’s average effect increased over the course of the study.','The cost of implementing the intervention was similar at all sites.'],'Holding adoption duration constant directly tests whether size still predicts the effect.',I);
   case 14:return q('By the time '+n+' presented the findings on '+metric+' in '+site+', the independent audit ___, and the reviewers had already returned their comments. Which choice conforms to Standard English conventions?', 'had been completed',['has been completed','will be completed','is being completed'],'Both the audit and comments preceded the past presentation; the passive past perfect is appropriate.',G);
   case 15:return q('The dataset from '+site+' contained several limitations, including uneven sampling, uncertainty about measurement calibration, and a potential selection bias ___ nevertheless, the authors argued that it could inform the design of subsequent trials. Which choice conforms to Standard English conventions?', ';',[',',':','(no punctuation)'],'A semicolon separates independent clauses joined by the conjunctive adverb nevertheless.',G);
   case 19:return q('In '+site+', the overall index of '+goal+' remained stable after the intervention. At several locations, however, the indicators changed in opposite directions. ___, the lack of change in the aggregate index should not be interpreted as evidence that nothing changed locally. Which choice is the most logical transition?', 'Accordingly',['Conversely','Incidentally','Nevertheless'],'The caution follows from the fact that local gains and losses may cancel in an aggregate.',E);
   case 23:return q('An intervention to improve '+goal+' in '+site+' showed a short-term benefit. Reports from later years were less consistent. ___, a review concluded that the reliability of the initial results was better established than their long-term applicability. Which transition is most logical?', 'On balance',['In other words','In contrast','For instance'],'The review synthesizes both findings; it neither simply rephrases nor gives an example of one.',E);
  }
 }
 switch(j){
 case 0:return q(study+' The first results suggested a possible improvement in '+goal+', but the researchers emphasized that the evidence would need to be independently verified. They described their conclusion as ___. Which choice completes the text with the most logical and precise word?',hard?'provisional':easy?'tentative':'preliminary',['conclusive','arbitrary','irrelevant'],'The conclusion is subject to later verification, so it is not final.',C);
 case 1:return q(study+' A second experiment reproduced the same pattern in '+metric+' under different conditions. The results ___ the original findings. Which choice completes the text with the most logical and precise word?',hard?'corroborated':easy?'supported':'substantiated',['invalidated','obscured','preceded'],'Independent replication provides support for the original finding.',C);
 case 2:return q('A proposed program in '+site+' depends on '+change+'. The program is intended to lessen the adverse effects of existing conditions without removing those conditions entirely. Its developers hope the program will ___ the problem. Which choice completes the text with the most precise word?',hard?'mitigate':'reduce',['replicate','disregard','intensify'],'To mitigate is to make a problem less severe.',C);
 case 3:return q(study+' Most sites showed similar changes, but a single location produced a result far outside the observed range. The team treated that measurement as ___. Which choice completes the text most logically?',hard?'anomalous':'unusual',['representative','predictable','consistent'],'The measurement differs sharply from the prevailing pattern.',C);
 case 4:return q(study+' The report opens by describing a promising initial result. It then explains how an overlooked difference between the groups might account for the result. What is the main purpose of the text?', 'To explain why an initially persuasive finding requires further examination.', ['To provide instructions for implementing '+change+'.','To prove that '+change+' cannot affect '+goal+'.','To argue that all studies of '+site+' are unreliable.'],'The second part introduces a potential alternative explanation for the initial result.',C);
 case 5:return q('Text 1: A researcher argues that '+change+' improves '+goal+' in '+site+' because a recent trial produced positive results.\n\nText 2: '+n+' notes that participants in the trial were selected from unusually well-resourced locations. '+(hard?'The researcher suggests that this selection may interact with the intervention itself.':'The researcher recommends testing other locations before drawing a broad conclusion.')+'\n\nBased on the texts, how would the author of Text 2 most likely respond to Text 1?',hard?'The observed effect may depend on the characteristics of the sampled locations.':'The trial is promising, but its conclusion should be tested in other locations.', ['The original trial demonstrates that resources have no effect.','The observed improvement was fabricated.','No trial of this approach could yield useful evidence.'],'Text 2 questions generalizability rather than rejecting the observed result.',C);
 case 6:return q(study+' The experimental group improved, but '+n+' cautioned that its members had been selected for unusually high motivation. The comparison group was selected randomly. Which inference is best supported?', 'The way the groups were formed could partly explain the difference.', ['Random selection necessarily lowered the comparison group’s performance.','The intervention had no possible effect.','Both groups were equivalent before the study.'],'A difference in selection makes it harder to isolate the intervention’s effect.',I);
 case 7:return q(study+' The team measured an index of '+goal+' at two sites.\nSite A: before '+x+', after '+y+'\nSite B: before '+y+', after '+z+'\nWhich statement is supported by the data?',hard?'Site A had the larger percentage increase in the index.':'Site A had the larger absolute increase in the index.', ['Site B had no change.','Site B ended with a lower index than Site A.','Both sites had the same increase.'],'Site A increased by '+(y-x)+' from a smaller initial value; Site B increased by '+(z-y)+' from a larger initial value.',I);
 case 8:return q(study+' The team predicts that '+change+' improves '+goal+' only when the initial level is low.'+h+' Which finding would most directly support the prediction?', 'A controlled comparison found a clear improvement at low-baseline sites but little change at high-baseline sites.', ['A survey found that most sites already had high baseline values.','An uncontrolled study found an improvement at every site.','A report described the cost of '+change+'.'],'The prediction concerns how the effect varies with baseline level; the correct comparison directly tests that.',I);
 case 9:return q(study+' A report describes three locations: P, Q, and R. The measured index of '+goal+' was '+a+' at P, '+b+' at Q, and '+(a+b)+' at R. Which statement is consistent with the results?', 'The index at R equals the sum of the indices at P and Q.', ['The index at P exceeds that at Q.','The index at Q equals the index at R.','The three locations had identical index values.'],'The reported values are '+a+', '+b+', and '+(a+b)+'.',I);
 case 10:return q('Originally, '+n+' expected that '+metric+' in '+site+' would change immediately after '+change+'. Early measurements showed no clear difference; six months later, however, a consistent improvement appeared. Which choice states the main idea?', 'The measured improvement emerged after a delay rather than immediately.', ['The researchers discovered that measurement is impossible.','The initial prediction was fully confirmed by early measurements.','The improvement disappeared after six months.'],'The text contrasts the lack of an early effect with a later improvement.',I);
 case 11:return q(study+' The researchers could not distinguish between improvement caused by the intervention and improvement caused by seasonal changes. Which result, if true, would most directly address this limitation?', 'An otherwise similar control group measured during the same season did not show the improvement.', ['A later report used a longer description of the intervention.','The participants preferred the intervention.','A different study used another measurement tool.'],'A concurrent comparison helps account for seasonal influences.',I);
 case 12:return q(study+' The effect was initially thought to depend on '+change+' alone. '+(hard?'However, a statistical model that accounted for existing differences among sites left only a small estimated effect. Which conclusion is most justified?':'However, a second analysis accounting for existing differences among sites found a smaller estimated gain. Which conclusion is most justified?'), 'The initial estimate may have overstated the independent effect of the intervention.', ['The intervention is necessarily ineffective in every setting.','The second analysis proves all differences were random.','The first and second analyses establish identical estimates.'],'Accounting for preexisting differences reduced or complicated the estimated independent effect.',I);
 case 13:return q('The collection of measurements from '+site+', together with the notes on '+metric+', ___ stored in a separate archive yesterday. Which choice conforms to Standard English conventions?', 'was',['were','are','have been'],'The subject is singular “collection,” and “yesterday” calls for past tense.',G);
 case 14:return q('By the time the team began its second analysis of '+site+', '+n+' ___ the initial measurements. Which choice conforms to Standard English conventions?', 'had recorded',['will record','records','has been recording'],'The recording was completed before another past action, so past perfect is appropriate.',G);
 case 15:return q('The researchers measured '+metric+' at each site ___ they then compared the results with earlier records. Which choice conforms to Standard English conventions?', ';',[',','and,','(no punctuation)'],'Both parts are independent clauses. A semicolon correctly joins them; the second does not explain or define the first.',G);
 case 16:return q('The group used a calibrated device ___ readings were checked before every trial in '+site+'. Which choice conforms to Standard English conventions?', 'whose',['who','which','its'],'“Whose” is the possessive relative pronoun modifying the device.',G);
 case 17:return q('After comparing the first and second sets of measurements from '+site+', ___ reported that the results were consistent. Which choice conforms to Standard English conventions?', n+' and the other researchers',['the measurements','the report','the laboratory equipment'],'The modifier must describe the people who performed the comparison.',G);
 case 18:return q('The project in '+site+' involved three activities: recording '+metric+', comparing the measurements, and ___ the results. Which choice conforms to Standard English conventions?', 'interpreting',['interpret','interpreted','to interpret'],'The list uses parallel -ing forms.',G);
 case 19:return q('The researchers initially planned to study only one location in '+site+'. They discovered that local conditions varied considerably. ___, they expanded the study to include additional locations. Which transition is most logical?', hard?'Consequently':'Therefore',['Nevertheless','Conversely','For instance'],'Expanding the study is a consequence of discovering variation.',E);
 case 20:return q(study+' The initial results suggested that the intervention improved '+goal+'. ___, the follow-up revealed that the improvement did not persist. Which transition is most logical?', hard?'Nonetheless':'However',['Moreover','Thus','In particular'],'The follow-up contrasts with the initial positive results.',E);
 case 21:return q('While researching '+site+', a student took the following notes:\n• '+n+' oversaw a project involving '+unit+'.\n• The project measured '+metric+' at '+x+' locations.\n• The team spent '+k+' months collecting measurements.\n• The report focused on '+goal+'.\nThe student wants to emphasize the duration of data collection. Which choice most effectively uses relevant information from the notes?', 'The team collected measurements for '+k+' months.', ['The project focused on '+goal+'.',n+' oversaw the project involving '+unit+'.','Measurements were taken at '+x+' locations.'],'Only the selected sentence states how long collection lasted.',E);
 case 22:return q('While researching '+site+', a student took the following notes:\n• Group A used '+change+'.\n• Group B did not.\n• Group A scored '+y+' on an index of '+goal+'.\n• Group B scored '+x+'.\nThe student wants to compare the two groups’ results. Which choice uses relevant information most effectively?', 'Group A scored '+y+', whereas Group B scored '+x+' on the same index.', ['Group A used '+change+'.','Group B was included in the research.','The researchers measured '+goal+'.'],'The chosen sentence gives both values and explicitly compares them.',E);
 case 23:return q('The researchers wanted to improve '+goal+' in '+site+'. They tested '+change+' in controlled trials. ___, they adjusted their methods based on feedback and conducted another experiment. Which choice completes the text with the most logical transition?', 'Subsequently',['In contrast','For example','Nevertheless'],'The actions are presented in chronological order.',E);
 case 24:return q('A student describes the work of '+n+' in '+site+': “The team measured '+metric+' and used those measurements to evaluate '+goal+'. Unlike earlier projects, this one compared changes at several locations.” Which choice best integrates the ideas to emphasize how the study differs from earlier work?', 'Unlike earlier projects, the team evaluated '+goal+' by comparing measurements across several locations.', ['The team measured '+metric+' during a project.','Earlier projects were also research studies.','The project used measurements to study '+goal+'.'],'The correct sentence expresses the contrast and the specific methodological difference.',E);
 case 25:return q('The following sentences are from a fictional report about '+site+'. “Measurements of '+metric+' were initially inconsistent. Repeated calibration of the instruments brought the readings into closer agreement. The revisions did not alter the objects being measured.” Which choice best describes the function of the final sentence?', 'It clarifies that the improved consistency came from changes to measurement rather than changes to the objects.', ['It introduces a new independent study.','It argues that instruments should never be calibrated.','It contradicts the statement about improved consistency.'],'The final sentence distinguishes an adjustment to measurement from a change in the subject itself.',C);
 default:return q(study+' The report found an association between '+change+' and '+goal+'. '+(hard?'A second team replicated the association but noted that the same association could result from an unmeasured third factor.':'The report acknowledges that other factors may have affected the outcome.')+' Which statement best captures the distinction between the finding and the interpretation?', 'The association is observed, but a causal explanation requires additional evidence.', ['The association establishes a causal effect beyond doubt.','The research demonstrates that neither variable can be measured.','The research rules out all alternative explanations.'],'Association is not sufficient on its own to establish causation.',I);
 }
 });
}
const mathFactories=[
 (r)=>{let a=int(r,2,15),x=int(r,3,22),b=int(r,4,35);return ['If '+a+'x − '+b+' = '+(a*x-b)+', what is the value of x?',x,'Add '+b+' to both sides, then divide by '+a+'.',A]},
 (r)=>{let a=int(r,2,10),b=int(r,4,18),x=int(r,3,14);return ['A number x satisfies '+a+'(x + '+b+') = '+a*(x+b)+'. What is x?',x,'Divide by '+a+' and subtract '+b+'.',A]},
 (r)=>{let a=int(r,2,12),b=int(r,5,30),x=int(r,3,18);return ['A line passes through (0, '+b+') and ('+x+', '+(a*x+b)+'). What is the slope?',a,'Divide the change in y by the change in x.',A]},
 (r)=>{let a=int(r,2,14),b=int(r,4,28),x=int(r,3,15);return ['The cost in dollars of renting equipment for x hours is C(x) = '+a+'x + '+b+'. What is the cost for '+x+' hours?',a*x+b,'Substitute '+x+' for x.',A]},
 (r)=>{let a=int(r,3,19),b=int(r,2,12);return ['A line has slope '+a+' and passes through the point ('+b+', '+a*b+'). What is its y-intercept?',0,'Substitute the point into y = mx + b; the intercept is 0.',A]},
 (r)=>{let a=int(r,2,12),b=int(r,3,20),x=int(r,4,18);return ['A supplier charges $'+a+' per item plus a fixed delivery fee of $'+b+'. The total bill is $'+(a*x+b)+'. How many items were ordered?',x,'Subtract the fixed fee and divide by the unit cost.',A]},
 (r)=>{let a=int(r,3,20),b=int(r,2,12),x=int(r,2,14);return ['The function f(x) = '+a+'x − '+b+'. If f(n) = '+(a*x-b)+', what is n?',x,'Solve the linear equation '+a+'n − '+b+' = '+(a*x-b)+'.',A]},
 (r)=>{let a=int(r,3,15),b=int(r,4,25),c=int(r,2,11);return ['A store sells '+a+' packs of pencils with '+b+' pencils in each pack. '+c+' individual pencils are sold separately. How many pencils are sold?',a*b+c,'Multiply packs by pack size and add the individual pencils.',D]},
 (r)=>{let a=int(r,3,18)*100,b=pick([5,10,15,20,25,30,35,40],r);return ['A device originally costs $'+a+'. Its price is reduced by '+b+'%. What is the new price in dollars?',a*(100-b)/100,'Multiply the original price by '+(100-b)+'/100.',D]},
 (r)=>{let a=int(r,2,12),b=int(r,2,10),c=int(r,3,14);return ['A recipe uses '+a*b+' grams of sugar for '+b+' servings. How many grams are needed for '+c+' servings?',a*c,'The amount per serving is '+a+' g; multiply by '+c+'.',D]},
 (r)=>{let a=int(r,8,32),b=int(r,2,8);return ['The data are '+a+', '+(a+b)+', '+(a+2*b)+', '+(a+3*b)+', and '+(a+4*b)+'. What is their median?',a+2*b,'The middle value of the five ordered observations is '+(a+2*b)+'.',D]},
 (r)=>{let a=int(r,2,12),b=int(r,2,8);return ['The mean of the four numbers '+a+', '+(a+b)+', '+(a+2*b)+', and n is '+(a+2*b)+'. What is n?',a+5*b,'Multiply the mean by 4, then subtract the other three numbers.',D]},
 (r)=>{let a=int(r,3,12),b=int(r,2,10);return ['A rectangle has length '+(a+b)+' cm and width '+a+' cm. What is its perimeter, in centimeters?',2*(2*a+b),'Perimeter = 2(length + width).',T]},
 (r)=>{let a=int(r,2,12),b=int(r,3,14);return ['A triangle has a base of '+2*a+' meters and a perpendicular height of '+b+' meters. What is its area in square meters?',a*b,'Area = one-half of base times height.',T]},
 (r)=>{let a=int(r,2,20);return ['A right triangle has legs '+3*a+' and '+4*a+'. What is the length of the hypotenuse?',5*a,'The Pythagorean theorem gives the 3–4–5 ratio.',T]},
 (r)=>{let a=int(r,2,16);return ['A circle has diameter '+2*a+'. If its area is kπ, what is k?',a*a,'The radius is '+a+', so k = r².',T]},
 (r)=>{let a=int(r,2,12),b=int(r,3,16);return ['A rectangular prism has dimensions '+a+', '+b+', and '+(a+2)+'. What is its volume?',a*b*(a+2),'Multiply the three dimensions.',T]},
 (r)=>{let a=int(r,2,12),b=int(r,3,16);return ['One acute angle in a right triangle measures '+(a+b)+'°. What is the measure, in degrees, of the other acute angle?',90-a-b,'The two acute angles sum to 90°.',T]},
 (r)=>{let a=int(r,2,16),b=int(r,3,19);return ['The equation (x − '+a+')(x + '+b+') = 0 has two solutions. What is the positive solution?',a,'Set each factor equal to zero.',F]},
 (r)=>{let a=int(r,2,12),b=int(r,3,18),x=int(r,2,9);return ['For f(x) = '+a+'x² + '+b+', what is f('+x+')?',a*x*x+b,'Substitute '+x+' and evaluate the square before multiplying.',F]},
 (r)=>{let a=int(r,2,9),x=int(r,2,5);return ['If '+a+'^n = '+a**x+', what is the value of n?',x,'Express the right-hand side as a power of '+a+'.',F]},
 (r)=>{let a=int(r,2,12),b=int(r,3,10);return ['The function f(x) = (x − '+a+')² + '+b+' has a minimum value. What is that value?',b,'The squared term cannot be negative and equals zero at x = '+a+'.',F]},
 (r)=>{let a=int(r,2,12),b=int(r,2,11);return ['For positive x, x² = '+(a*b)**2+'. What is x?',a*b,'Take the positive square root.',F]},
 (r)=>{let a=int(r,2,11),b=int(r,4,12),x=int(r,3,18);return ['Solve the system y = '+a+'x + '+b+' and y = '+(a+2)+'x + ('+(b-2*x)+'). What is x?',x,'Equate the two y expressions and solve the resulting equation.',A]},
 (r)=>{let a=int(r,2,8),b=int(r,3,12);return ['The expression x² + '+(a+b)+'x + '+a*b+' is equal to (x + a)(x + b). What is a + b?',a+b,'The coefficient of x equals the sum of the constants.',F]},
 (r)=>{let a=int(r,4,18),b=int(r,2,10),c=int(r,2,5);return ['A sequence begins '+a+', '+(a+b)+', '+(a+2*b)+' and has a constant difference. What is term '+(c+4)+'?',a+(c+3)*b,'Add '+b+' a total of '+(c+3)+' times to the first term.',A]},
 (r)=>{let a=int(r,5,16),b=int(r,2,6);return ['A sample of '+a*b+' objects contains '+a+' red objects. What percentage of the sample is red, rounded to the nearest whole percent?',Math.round(100/b),'Divide the red count by the total, multiply by 100, then round.',D]},
 (r)=>{let a=int(r,3,12),b=int(r,4,15);return ['A survey sampled '+a*20+' people in a town. '+5*b+'% selected option A. How many respondents selected A?',a*b,'Multiply '+a*20+' by '+5*b+'/100.',D]},
 (r)=>{let a=int(r,2,12),b=int(r,6,22);return ['A machine makes '+a*b+' components in '+b+' minutes at a constant rate. How many components does it make in 60 minutes?',60*a,'The rate is '+a+' components per minute.',D]},
 (r)=>{let a=int(r,2,12),b=int(r,4,15);return ['A circle has radius '+a+' cm. An enlarged copy has radius '+a*b+' cm. By what factor did its circumference increase?',b,'Circumference is proportional to radius.',T]},
 // More challenging multistep problems
 (r)=>{let a=int(r,3,14),b=int(r,2,9),x=int(r,4,16);return ['The equations '+a+'x + '+b+'y = '+(a*x+b*(x+2))+' and y − x = 2 form a system. What is x + y?',2*x+2,'Substitute y = x + 2, solve x = '+x+', then add y = '+(x+2)+'.',A]},
 (r)=>{let a=int(r,2,9),b=int(r,3,18),u=int(r,3,14);return ['A linear function satisfies f('+u+') = '+(a*u+b)+' and f('+(u+3)+') = '+(a*(u+3)+b)+'. What is f(0)?',b,'The slope is '+a+'. Substitute one point into f(x) = '+a+'x + b.',A]},
 (r)=>{let a=int(r,2,9),b=int(r,3,14),c=int(r,2,8);return ['For all real x, '+a+'(x + '+b+') = '+a+'x + k. The equation '+c+'t = k has exactly one solution t. What is '+c+'t?',a*b,'Distribute to obtain k = '+a*b+'. Since '+c+'t = k, that is the requested value.',A]},
 (r)=>{let a=int(r,3,14),b=int(r,2,11),c=int(r,2,8);return ['A theater sells '+(a+b+c)+' tickets. Adult tickets cost $'+(b+c)+' and student tickets cost $'+b+'. The revenue is $'+(a*(b+c)+(b+c)*b)+'. How many adult tickets were sold?',a,'Let x be adults and '+(a+b+c)+' − x be students. Solve the revenue equation.',A]},
 (r)=>{let a=int(r,2,10),b=int(r,3,13),x=int(r,2,9);return ['For f(x) = '+a+'x + '+b+' and g(x) = x², what is f(g('+x+')) − g(f(0))?',a*x*x+b-b*b,'Evaluate g('+x+') = '+x*x+', then f of that value; subtract '+b+'².',F]},
 (r)=>{let a=int(r,2,12),b=int(r,3,15);return ['The roots of x² − '+(a+b)+'x + k = 0 are positive integers whose difference is '+Math.abs(a-b)+'. What is k?',a*b,'Their sum is '+(a+b)+' and their difference is '+Math.abs(a-b)+', so their product is '+a*b+'.',F]},
 (r)=>{let a=int(r,2,9),b=int(r,3,18);return ['A parabola has equation y = '+a+'(x − '+b+')² − '+(a*b*b)+'. It intersects the x-axis at x = 0 and at x = c. Find c.',2*b,'Set y = 0, divide by '+a+', and solve (x − '+b+')² = '+b*b+'.',F]},
 (r)=>{let a=int(r,2,9),b=int(r,2,12);return ['The function f(x) = '+a+'x² + bx + '+b+' has its vertex at x = −'+b+'. What is the coefficient b?',2*a*b,'The vertex x-coordinate is −b/(2a). Solve for the coefficient.',F]},
 (r)=>{let a=int(r,2,8),b=int(r,3,6),c=int(r,2,5);return ['A population starts at '+a*100+' and triples every '+b+' years. It reaches '+a*100*3**c+' after t years. What is t?',b*c,'The ratio is 3^'+c+', so '+c+' tripling periods have elapsed.',F]},
 (r)=>{let a=int(r,2,8),b=int(r,3,11);return ['For x ≠ '+a+', the expression (x² − '+a*a+')/(x − '+a+') equals x + k. What is its value at x = '+(a+b)+'?',2*a+b,'Factor the numerator as (x − '+a+')(x + '+a+'), cancel, and substitute.',F]},
 (r)=>{let a=int(r,2,9),b=int(r,3,12);return ['The equation √(x + '+b+') = '+a+' has one real solution. What is x?',a*a-b,'Square both sides and subtract '+b+'. The result satisfies the original equation.',F]},
 (r)=>{let a=int(r,2,9),b=int(r,3,12),c=int(r,2,6);return ['If ('+a+'^x)^'+c+' = '+a+'^'+(b*c)+', what is x?',b,'Multiply exponents and equate '+c+'x = '+(b*c)+'.',F]},
 (r)=>{let a=int(r,3,18),b=pick([10,20,30,40,50],r);return ['A price of $'+a*100+' is increased by '+b+'% and then decreased by '+b+'%. How many dollars less than the original price is the final price?',a*b*b/100,'The multiplier is (1 + p)(1 − p) = 1 − p², with p = '+b+'/100.',D]},
 (r)=>{let a=int(r,3,12),b=int(r,3,12),k=int(r,2,6);return ['Group A has '+a+' members with a mean score of '+(k*10)+'. Group B has '+b+' members with a mean score of '+(k*10+20)+'. What is the combined mean rounded to the nearest whole number?',Math.round((a*k*10+b*(k*10+20))/(a+b)),'Add the two groups’ total scores and divide by their combined size, then round.',D]},
 (r)=>{let a=int(r,3,12),b=int(r,3,14);return ['A bag has '+a+' blue and '+b+' red tokens. If one blue token and one red token are added, how many tokens must be drawn without replacement to guarantee drawing at least one blue token?',b+2,'There are now '+(b+1)+' red tokens. One additional draw guarantees a blue token.',D]},
 (r)=>{let a=int(r,3,12),b=int(r,4,14);return ['A car travels '+a*60+' kilometers at '+60+' km/h and then '+b*40+' kilometers at 40 km/h. What is the average speed for the whole trip, rounded to the nearest km/h?',Math.round((a*60+b*40)/(a+b)),'Total distance divided by total time gives the average speed.',D]},
 (r)=>{let a=int(r,2,8),b=int(r,3,12);return ['A right triangle has legs '+3*a+' and '+4*a+'. A similar triangle has hypotenuse '+5*a*b+'. What is the area of the larger triangle?',6*a*a*b*b,'Its linear scale factor is '+b+'. Area scales by '+b*b+'.',T]},
 (r)=>{let a=int(r,2,10),b=int(r,3,9);return ['A circle centered at ('+a+', −'+b+') passes through ('+(a+3*b)+', −'+b+'). Its equation is (x − '+a+')² + (y + '+b+')² = k. What is k?',9*b*b,'The radius is the horizontal distance '+3*b+'; square it.',T]},
 (r)=>{let a=int(r,2,9),b=int(r,3,10);return ['A right triangle has opposite side '+3*a+' and hypotenuse '+5*a+' relative to angle θ. Another similar triangle has adjacent side '+4*a*b+'. What is its hypotenuse?',5*a*b,'The first triangle has adjacent side '+4*a+'. Scale all sides by '+b+'.',T]},
 (r)=>{let a=int(r,2,12),b=int(r,2,9);return ['A cylinder has radius '+a+' and height '+b+'. A second cylinder has twice the radius and half the height. The volume of the second cylinder is kπ. What is k?',2*a*a*b,'V = πr²h; doubling radius and halving height doubles volume.',T]},
 (r)=>{let a=int(r,2,10),b=int(r,4,12);return ['A sector of a circle of radius '+a+' has central angle '+(360/b)+'°. Its area is expressed as kπ/'+b+'. What is k?',a*a,'The sector represents 1/'+b+' of the full circle, whose area is '+a*a+'π.',T]},
 (r)=>{let a=int(r,2,12),b=int(r,3,14);return ['Two parallel lines are crossed by a transversal. A pair of same-side interior angles measures ('+a+'x + '+b+')° and ('+a+'x − '+b+')°. What is '+a+'x?',90,'Same-side interior angles are supplementary; their sum is 180°.',T]},
 (r)=>{let a=int(r,2,12),b=int(r,2,9);return ['A rectangular prism has a square base of side '+a+' and height '+b+'. Every dimension is enlarged by a factor of 3. By how many cubic units does its volume increase?',26*a*a*b,'The volume becomes 27 times the original; the increase is 26 times its original volume.',T]},
 (r)=>{let a=int(r,3,14),b=int(r,2,8);return ['A line is perpendicular to y = −1/'+a+' x + '+b+' and passes through (2, '+(2*a+b)+'). What is its y-intercept?',b,'Its slope is '+a+', the negative reciprocal. Substitute the given point.',A]},
 (r)=>{let a=int(r,2,9),b=int(r,3,10),c=int(r,2,5);return ['The polynomial p(x) = (x − '+a+')(x + '+b+')(x − '+c+') has constant term k. What is k?',a*b*c,'Evaluate p(0): (−'+a+')('+b+')(−'+c+').',F]},
 (r)=>{let a=int(r,2,10),b=int(r,3,15);return ['Two quantities satisfy y = k/x, where k is constant. When x = '+a+', y = '+b+'. If x doubles, what is 2y?',b,'For inverse variation, doubling x halves y, so 2y equals the original y.',F]},
 (r)=>{let a=int(r,2,9),b=int(r,3,12);return ['A quadratic has zeros at '+a+' and '+(a+2*b)+'. What is the x-coordinate of the vertex?',a+b,'The axis of symmetry is the midpoint of the two zeros.',F]},
 (r)=>{let a=int(r,2,8),b=int(r,4,14);return ['A line of best fit is y = '+a+'x + '+b+'. At x = 10, the observed y is '+(10*a+b+7)+'. What is the residual (observed minus predicted)?',7,'The predicted value is '+(10*a+b)+'; subtract it from the observed value.',D]}
];
function mathSection(seed,track){
 const r=rng(seed);const easy=mathFactories.slice(0,30),hard=mathFactories.slice(30);
 let chosen=track==='easy'?shuffle(easy,r).slice(0,22):track==='hard'?shuffle(hard,r).slice(0,22):[...shuffle(easy,r).slice(0,12),...shuffle(hard,r).slice(0,10)];
 return chosen.map((f,j)=>{
 let [prompt,value,explanation,topic]=f(r);value=Math.round(value*1e8)/1e8;
 if(!Number.isFinite(value))throw Error('Invalid math answer');
 let answer=String(value);
 if([3,7,11,15,19].includes(j))return {prompt,answer,options:null,explanation,topic};
 let delta=Math.max(1,Math.round(Math.abs(value)*.1)),wrong=[value-delta,value+delta,value+2*delta].map(String);
 return mc(prompt,answer,wrong,explanation,topic,r);
 });
}
export function expandedBank(n){
 const contexts=shuffle(settings,rng(189431));
 const start=((n-4)*5)%contexts.length;
 const rotated=[...contexts.slice(start),...contexts.slice(0,start)];
 const seed=n*100071;
 const uniqueMath=new Set();
 function mathUnique(s,t){
  for(let tries=0;tries<100;tries++){
   const qs=mathSection(s+tries*31,t);
   if(new Set(qs.map(q=>q.prompt)).size===qs.length&&qs.every(q=>!uniqueMath.has(q.prompt))){for(const q of qs)uniqueMath.add(q.prompt);return qs}
  }
  throw Error('Unable to produce distinct Math questions');
 }
 return {rw1:reading(seed,'medium',rotated.slice(0,27),0),rwEasy:reading(seed+101,'easy',rotated.slice(27,54),27),rwHard:reading(seed+202,'hard',rotated.slice(54,81),54),m1:mathUnique(seed+303,'medium'),mEasy:mathUnique(seed+404,'easy'),mHard:mathUnique(seed+505,'hard')};
}
