from zipfile import ZipFile
from xml.etree import ElementTree as ET
import sys,json
with ZipFile(sys.argv[1]) as z:
    root=ET.fromstring(z.read('word/document.xml'))
ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
paragraphs=[]
for p in root.findall('.//w:body//w:p',ns):
    text=''.join(('\t' if t.tag.endswith('}tab') else '\n' if t.tag.endswith('}br') else t.text or '') for t in p.iter() if t.tag.rsplit('}',1)[-1] in ('t','tab','br'))
    if text.strip():paragraphs.append(text)
print(json.dumps({'text':'\n\n'.join(paragraphs),'paragraphs':paragraphs},ensure_ascii=False))
