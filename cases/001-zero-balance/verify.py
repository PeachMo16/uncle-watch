"""Author-run cross-parser verification; not an independent reviewer sign-off."""
from pathlib import Path
from decimal import Decimal
import hashlib
import json
import xml.etree.ElementTree as ET

case = Path(__file__).resolve().parent
root = case.parent.parent
data = root / 'data/people/1206290/form4'
facts = json.loads((case / 'evidence.json').read_text())
filings = {}
for source in facts['sources']:
    raw = (data / (source['filingDate'] + '_' + source['id'] + '.xml')).read_bytes()
    assert hashlib.sha256(raw).hexdigest() == source['sha256'], source['id']
    r = ET.fromstring(raw)
    assert r.findtext('issuer/issuerCik').lstrip('0') == source['issuerCik']
    owners = [x.text.lstrip('0') for x in r.findall('.//rptOwnerCik')]
    assert facts['ownerCik'] in owners
    assert len(r.findall('.//nonDerivativeTransaction')) == source['commonTransactionRows']
    assert len(r.findall('.//derivativeTransaction')) == source['derivativeTransactionRows']
    filings[source['id']] = r

focus = filings[facts['sale']['accession']]
sales = [t for t in focus.findall('.//nonDerivativeTransaction') if t.findtext('transactionCoding/transactionCode') == 'S']
assert len(sales) == 1
sale = sales[0]
shares = Decimal(sale.findtext('transactionAmounts/transactionShares/value'))
price = Decimal(sale.findtext('transactionAmounts/transactionPricePerShare/value'))
assert shares == facts['sale']['shares'] and price == Decimal(str(facts['sale']['price']))
assert shares * price == Decimal(str(facts['sale']['grossProceeds']))
assert sale.findtext('postTransactionAmounts/sharesOwnedFollowingTransaction/value') == '0'
assert sale.find('postTransactionAmounts/sharesOwnedFollowingTransaction/footnoteId').attrib['id'] == 'F2'
notes = {n.attrib['id']: n.text for n in focus.findall('footnotes/footnote')}
assert facts['remainingOptions']['quote'] in notes['F2']
assert all(x in notes['F1'] for x in ['100,000', '150,000', '200,986', 'net exercise'])

for grant in facts['grants']:
    rows = [t for t in filings[grant['accession']].findall('.//derivativeTransaction') if t.findtext('transactionCoding/transactionCode') == 'A']
    assert len(rows) == 1
    assert Decimal(rows[0].findtext('transactionAmounts/transactionShares/value')) == grant['shares']
    assert Decimal(rows[0].findtext('conversionOrExercisePrice/value')) == Decimal(str(grant['exercisePrice']))
    assert rows[0].findtext('transactionDate/value') == grant['date']
assert sum(g['shares'] for g in facts['grants']) == 650000

for company in facts['companies']:
    sales = [t for accession in company['sources'] for t in filings[accession].findall('.//nonDerivativeTransaction') if t.findtext('transactionCoding/transactionCode') == 'S']
    assert len(sales) == company['saleRows']
    assert len(set(t.findtext('transactionDate/value') for t in sales)) == company['saleDays']
    assert sum(Decimal(t.findtext('transactionAmounts/transactionShares/value')) for t in sales) == company['saleShares']
print('Author cross-check passed: 23 XML hashes/owners/issuers/row counts; sale, balance-footnote linkage, 5 grants, 3 company summaries. Independent review remains pending.')
