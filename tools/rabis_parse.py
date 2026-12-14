import re,collections
KZ=str.maketrans('ЌќЄєЅѕЎўЇїҐґЈјЋћ','ҚқҒғҢңҰұҮүӨөӘәҺһ')
MARK=re.compile(rb'[\x01-\x63]\x00\x00    (?=[\x01-\x3f].[\x00-\xff][\x00\x01])')
def head(b,i):
    return i+5<=len(b) and 1<=b[i]<=0x40 and b[i+1]>=1 and b[i+3]<=1
def records(path):
    b=open(path,'rb').read()
    marks=[m for m in MARK.finditer(b)]
    for n,m in enumerate(marks):
        i=m.end(); lim=marks[n+1].start() if n+1<len(marks) else len(b)
        f=collections.defaultdict(list)
        while i<lim and head(b,i):
            code=b[i+2]+256*b[i+3]; ln=b[i+4]; j=i+5+ln
            while j<lim-48 and not head(b,j) and j-i<2000: j+=256
            if j-i>=2000: j=i+5+ln
            f[code].append(b[i+5:j].decode('cp1251','replace').translate(KZ).strip()); i=j
        yield lim-i,f
