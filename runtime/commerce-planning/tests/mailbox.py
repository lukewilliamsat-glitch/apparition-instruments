"""Loopback-only confirmation mailbox for the ephemeral Auth job. No relaying or message logs."""
import asyncio
import os
from pathlib import Path
from email.parser import BytesParser
from email.policy import default
from html.parser import HTMLParser
from urllib.parse import urlparse
from aiosmtpd.controller import Controller

class Confirmations(HTMLParser):
    def handle_starttag(self, tag, attrs):
        if tag != 'a':
            return
        link = dict(attrs).get('href', '')
        url = urlparse(link)
        if (url.scheme, url.netloc, url.path) == ('http', '127.0.0.1:9999', '/verify'):
            self.link = link

class Sink:
    async def handle_DATA(self, server, session, envelope):
        allowed = ['new@example.test', 'other@example.test']
        if len(envelope.rcpt_tos) != 1 or envelope.rcpt_tos[0] not in allowed:
            return '550 No external mail'
        message = BytesParser(policy=default).parsebytes(envelope.content)
        parser = Confirmations()
        for section in message.walk():
            if section.get_content_type() == 'text/html':
                parser.feed(section.get_content())
        if not hasattr(parser, 'link'):
            print('Confirmation URL missing from loopback email', flush=True)
            return '550 Invalid local test link'
        target = Path(os.environ['MAILBOX']) / envelope.rcpt_tos[0].split('@')[0]
        target.with_suffix('.tmp').write_text(parser.link)
        target.with_suffix('.tmp').replace(target)
        return '250 OK'

server = Controller(Sink(), hostname='127.0.0.1', port=2525)
server.start()
print('Isolated confirmation mailbox ready', flush=True)
asyncio.run(asyncio.Event().wait())
