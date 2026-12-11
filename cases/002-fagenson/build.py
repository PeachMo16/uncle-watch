"""Rebuild Fagenson's dated fact sheet from retained SEC originals (stdlib only)."""
import hashlib
import json
import re
import xml.etree.ElementTree as ET
from decimal import Decimal
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OWNER = ROOT / 'data/people/1215183'
CACHE = ROOT / 'data/cases/fagenson'
SOURCES = []


def source(path, accession, url):
    content = path.read_bytes()
    SOURCES.append({'accession': accession, 'url': url,
                    'cachePath': str(path.relative_to(ROOT)),
                    'sha256': hashlib.sha256(content).hexdigest()})
    return content.decode('utf-8')


def filing(date, accession):
    xml = source(OWNER / 'form4' / f'{date}_{accession}.xml', accession,
                 f'https://www.sec.gov/Archives/edgar/data/1215183/{accession.replace("-", "")}/ownership.xml')
    root = ET.fromstring(xml)
    assert root.findtext('issuer/issuerCik').lstrip('0') == '1758009'
    assert any(o.findtext('reportingOwnerId/rptOwnerCik').lstrip('0') == '1215183'
               for o in root.findall('reportingOwner'))
    return root


def note(root, identifier):
    return ' '.join(''.join(root.find(f'footnotes/footnote[@id="{identifier}"]').itertext()).split())


class HTMLText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, text):
        self.parts.append(text)


def html(filename, accession, document):
    parser = HTMLText()
    parser.feed(source(CACHE / filename, accession,
                       f'https://www.sec.gov/Archives/edgar/data/1758009/{accession.replace("-", "")}/{document}'))
    return ' '.join(' '.join(parser.parts).split())


initial = filing('2021-11-10', '0001213900-21-058018')
assert initial.findtext('nonDerivativeTable/nonDerivativeHolding/postTransactionAmounts/sharesOwnedFollowingTransaction/value') == '100000'
for phrase in ['August 27, 2020', 'Fagenson Fixed Income Partners, LLC', '$1.00 per share']:
    assert phrase in note(initial, 'F1')
assert '$8.85 per share' in note(initial, 'F2')
grants = [{'date': '2021-03-01', 'underlyingShares': 100000, 'exercisePrice': '8.85',
           'expiry': None, 'source': '0001213900-21-058018', 'locator': 'F2'}]
for date, accession in [('2022-10-19', '0001213900-22-065057'),
                        ('2023-01-30', '0001213900-23-005845'),
                        ('2024-10-04', '0001213900-24-085534'),
                        ('2025-02-21', '0001213900-25-016157')]:
    root = filing(date, accession)
    for row in root.findall('derivativeTable/derivativeTransaction'):
        assert row.findtext('transactionCoding/transactionCode') == 'A'
        grants.append({'date': row.findtext('transactionDate/value'),
                       'underlyingShares': int(row.findtext('underlyingSecurity/underlyingSecurityShares/value')),
                       'exercisePrice': row.findtext('conversionOrExercisePrice/value'),
                       'expiry': row.findtext('expirationDate/value'), 'source': accession})
    if date == '2022-10-19':
        assert 'success bonus' in note(root, 'F2') and 'QPhoton' in note(root, 'F2')
assert sum(g['underlyingShares'] for g in grants) == 750000

sale = filing('2025-09-17', '0001213900-25-088596')
assert 'Fagenson Fixed Income Partners, LLC' in note(sale, 'F1')
assert 'September 9 to September 12, 2025' in note(sale, 'F1')
sales = []
for row in sale.findall('nonDerivativeTable/nonDerivativeTransaction'):
    assert row.findtext('transactionCoding/transactionCode') == 'S'
    assert row.findtext('ownershipNature/directOrIndirectOwnership/value') == 'I'
    shares = int(row.findtext('transactionAmounts/transactionShares/value'))
    price = Decimal(row.findtext('transactionAmounts/transactionPricePerShare/value'))
    sales.append({'date': row.findtext('transactionDate/value'), 'shares': shares,
                  'price': str(price), 'grossProceeds': str((shares * price).quantize(Decimal('.01'))),
                  'reportedCommonSharesAfter': int(row.findtext('postTransactionAmounts/sharesOwnedFollowingTransaction/value'))})
assert len(sales) == 5 and sum(s['shares'] for s in sales) == 100000
assert sales[-1]['date'] == '2025-09-15' and sales[-1]['reportedCommonSharesAfter'] == 0
gross = sum(Decimal(s['grossProceeds']) for s in sales)
assert gross == Decimal('1556005.00')

rsu = filing('2026-04-14', '0001213900-26-043660')
assert rsu.findtext('nonDerivativeTable/nonDerivativeTransaction/transactionAmounts/transactionShares/value') == '22123'
assert 'restricted stock units' in note(rsu, 'F1') and '1/4' in note(rsu, 'F1')
proxy25 = html('proxy-2025.html', '0001213900-25-041135', 'ea0241096-01.htm')
s8 = html('s8-2025.html', '0001013762-25-001115', 'ea0235205-s8_quantum.htm')
proxy26 = html('proxy-2026.html', '0001213900-26-050296', 'ea0286926-04.htm')
for text, total, common, options in [(proxy25, '775,000', '100,000', '675,000'),
                                     (proxy26, '755,530', '105,530', '650,000')]:
    assert re.search(r'Robert Fagenson\s*\(3\)\s*' + total, text)
    assert re.search(r'\(3\) Consists of ' + common + r' shares of Common Stock owned currently and\s*' + options, text)
assert 'April 21, 2025' in proxy25 and 'April 27, 2026' in proxy26
assert re.search(r'Robert Fagenson Vice Chairman 850,000 \(11\) 750,000 100,000', s8)
assert 'including 75,000 shares of Common Stock issuable upon vesting of such options' in s8

index = json.loads(source(CACHE / 'owner-index-fresh.json', 'owner-submissions',
                          'https://data.sec.gov/submissions/CIK0001215183.json'))
recent = index['filings']['recent']
later = [{k: recent[k][i] for k in ['form', 'filingDate', 'accessionNumber']}
         for i, form in enumerate(recent['form'])
         if form in ['3', '3/A', '4', '4/A', '5', '5/A'] and recent['filingDate'][i] > '2025-09-17']
assert later == [{'form': '4', 'filingDate': '2026-04-14', 'accessionNumber': '0001213900-26-043660'}]
assert index['filings']['files'] == []

result = {
    'caseId': '002-fagenson', 'ownerCik': '1215183', 'issuerCik': '1758009',
    'name': 'Robert B. Fagenson', 'observedOn': '2026-09-04',
    'review': {'author': 'Codex', 'authorChecks': 'XML, HTML locators and Decimal arithmetic',
               'independentReview': 'pending'},
    'purchase': {'date': '2020-08-27', 'shares': 100000, 'price': '1.00', 'outlay': '100000.00',
                 'holder': 'Fagenson Fixed Income Partners, LLC', 'source': '0001213900-21-058018', 'locator': 'F1'},
    'sales': sales, 'grossProceeds': str(gross),
    'grossProceedsDividedByReportedPurchaseOutlay': str(gross / Decimal(100000)),
    'cashComparisonScope': 'Reported LLC block; gross proceeds, not personal net profit or total-investment return.',
    'optionGrants': grants,
    'mergerSuccessBonus': {'underlyingShares': 250000, 'exercisePrice': '2.37',
                          'source': '0001213900-22-065057', 'locator': 'F2'},
    'snapshots': [
        {'date': '2025-03-21', 'source': '0001013762-25-001115', 'locator': 'selling stockholders F11',
         'commonShares': 100000, 'optionUnderlyingShares': 750000, 'unvestedOptionUnderlyingShares': 75000},
        {'date': '2025-04-21', 'source': '0001213900-25-041135', 'locator': 'ownership F3',
         'commonShares': 100000, 'vestedOptionUnderlyingShares': 675000},
        {'date': '2026-04-27', 'source': '0001213900-26-050296', 'locator': 'ownership F3',
         'commonShares': 105530, 'vestedOptionUnderlyingShares': 650000}],
    'laterRsuGrant': {'date': '2026-04-13', 'units': 22123, 'source': '0001213900-26-043660',
                      'vesting': 'One quarter immediately and one quarter on each of June 30, September 30 and December 31, conditional on service.'},
    'laterOwnershipFilingsListedInFreshOwnerIndex': later,
    'openQuestions': [
        'Reconcile the later proxy common balance (105530) and option balance (650000) with the earlier LLC common sale and 750000-option disclosure. No matching 100000-share exercise was located in the retrieved owner index. Different ownership and vesting scopes prevent a simple balance roll-forward.',
        'Sale F1 says September 9–12; rows include September 15. Use transaction rows for dates and gross proceeds.',
        '2021 and 2023 option expirations are absent from the XML fields; grant sums are not an inventory at the September sale date.'
    ],
    'sources': SOURCES,
}
out = Path(__file__).with_name('evidence.json')
out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
print(f'Case 002: {len(SOURCES)} source hashes, {len(sales)} sales, ${gross}; independent review pending.')
