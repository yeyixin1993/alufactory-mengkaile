"""Read the publisher's daily Changjiang A00 midpoint, never guest chart data."""
from html.parser import HTMLParser
from decimal import Decimal, InvalidOperation
import re
from urllib.request import Request, urlopen

SOURCE_URL = 'https://www.cjys.net/price'


class _Tables(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows = []
        self.row = None
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == 'tr':
            self.row = []
        elif tag in ('td', 'th') and self.row is not None:
            self.cell = []

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag in ('td', 'th') and self.cell is not None:
            self.row.append(re.sub(r'\s+', '', ''.join(self.cell)))
            self.cell = None
        elif tag == 'tr' and self.row is not None:
            self.rows.append(self.row)
            self.row = None


def parse_daily_quote(html):
    parser = _Tables()
    parser.feed(html)
    header = None
    quotes = []
    for row in parser.rows:
        if '品种名称' in row and '今日均价' in row:
            header = row
            continue
        if header is None or len(row) != len(header):
            continue
        fields = dict(zip(header, row))
        if fields.get('品种名称') != '长江铝A00':
            continue
        if fields.get('成交单位') != '元/吨':
            raise ValueError('长江铝价单位变化，已保留原价格。')
        try:
            values = [Decimal(fields[name].replace(',', '')) for name in ('最低价', '最高价', '今日均价')]
            low, high, average = values
            if any(not value.is_finite() for value in values) or not 1000 <= low <= high <= 100000 or average != (low + high) / 2:
                raise ValueError
        except (KeyError, InvalidOperation, ValueError):
            raise ValueError('长江铝价区间与均价不一致，已保留原价格。') from None
        quotes.append({'date': fields.get('日期'), 'average': float(average)})
    if len(quotes) != 1:
        raise ValueError('未找到唯一的长江A00铝日报价，已保留原价格。')
    return quotes[0]


def fetch_market_quotes():
    request = Request(SOURCE_URL, headers={'User-Agent': 'Mozilla/5.0', 'Accept': 'text/html'})
    with urlopen(request, timeout=8) as response:
        data = response.read(2_000_001)
        if len(data) > 2_000_000:
            raise ValueError('行情响应过大，已保留原价格。')
        html = data.decode('utf-8')
    return [parse_daily_quote(html)], SOURCE_URL
