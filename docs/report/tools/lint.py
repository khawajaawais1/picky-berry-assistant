import re, sys
t=open(sys.argv[1],encoding='utf-8').read()
banned=["delve","intricate","robust","testament","multifaceted","underscore","leverage","dynamic","passionate","crucial","pivotal","landscape","realm","tapestry","navigate","harness","seamless","holistic","notably","furthermore","moreover","commendable","meticulous","showcase","shed light","invaluable","noteworthy","impressive","cutting-edge","state-of-the-art","revolutionize","plays a vital role","in today's world","it is worth noting","a solid foundation","a great job","in conclusion"]
absolute=["always","never","completely","perfectly","guarantee","every ","all "]
ranking=["main","lead","most","key","only","helped","assisted","supported"]
body=[l for l in t.split('\n') if not l.startswith(('|','FIG:','TABLE:','CODE:','EQ:','[','#','@'))]
text='\n'.join(body)
low=text.lower()
for w in banned:
    for m in re.finditer(r'\b'+re.escape(w)+r'\b',low): print('BANNED',w,'|',low[max(0,m.start()-50):m.end()+30].replace('\n',' '))
print('semicolons',text.count(';'),'emdash',t.count('—'),'endash',t.count('–'))
for m in re.finditer(r"\b\w+n't\b|\b\w+'(re|ve|ll|d|m)\b|\bit's\b",text,re.I): print('CONTRACTION',m.group())
for m in re.finditer(r'\?',text): print('QUESTION',text[max(0,m.start()-60):m.end()])
# paragraphs with <2 sentences
for para in text.split('\n\n'):
    p=para.strip()
    if not p or p.startswith(('-','1.','2.','3.','4.','5.','6.','7.')) or re.match(r'^\d+\. ',p): continue
    n=len(re.findall(r'[.!?](\s|$)',p))
    if n<2: print('ONE-SENTENCE PARA:',p[:90])
# ranking words in sections 14 and 16
for sec in ['# 14. Roles Distribution','# 16. Individual Performance','# 17. Individual Contribution']:
    s=t.split(sec)[1].split('\n# ')[0].lower()
    for w in ranking:
        for m in re.finditer(r'\b'+w+r'\b',s): print('RANKING',sec[:8],w,'|',s[max(0,m.start()-40):m.end()+20].replace('\n',' '))
for w in absolute:
    c=len(re.findall(r'\b'+w,low)); 
    if c: print('ABSOLUTE',repr(w),c)
print('words',len(text.split()))
