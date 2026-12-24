"""Exercise the shipped HTML in real GoTrue. No relay, mailbox files or third-party requests."""
import base64
import hashlib
import json
import os
import queue
import re
import secrets
import socketserver
import subprocess
import sys
import threading
import time
from email.parser import BytesParser
from email.policy import default
from html.parser import HTMLParser
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit

ROOT = Path(__file__).resolve().parent.parent
IP = '127.0.0.1'
PORT = 19069
AUTH = f'http://{IP}:{PORT}'
RECIPIENT = 'workshop@example.test'
MAIL = queue.Queue()
BODIES = {}
FETCHED = set()
stage = 'fixture setup'


def check(ok, condition):
    if not ok:
        raise RuntimeError(condition)


class Templates(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        path = urlsplit(self.path).path
        if path not in BODIES:
            self.send_error(404)
            return
        data = BODIES[path]
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)
        FETCHED.add(path)


class Mailbox(socketserver.StreamRequestHandler):
    """Single-recipient SMTP sink. Advertise neither authentication nor relaying."""
    timeout = 12

    def handle(self):
        def reply(line):
            self.wfile.write(line + b'\r\n')

        reply(b'220 localhost ESMTP fixture')
        accepted = False
        while raw := self.rfile.readline(4096):
            command = raw.strip().lower()
            if command.startswith((b'ehlo ', b'helo ')):
                reply(b'250 localhost')
            elif command.startswith(b'mail from:') or command == b'rset':
                accepted = False
                reply(b'250 OK')
            elif command.startswith(b'rcpt to:'):
                if accepted or not re.fullmatch(rb'rcpt to:\s*<workshop@example\.test>', command):
                    reply(b'550 Unknown local recipient')
                    return
                accepted = True
                reply(b'250 OK')
            elif command == b'data' and accepted:
                reply(b'354 End with dot')
                content = bytearray()
                while True:
                    line = self.rfile.readline(131072)
                    if not line or len(content) + len(line) > 262144:
                        reply(b'552 Invalid message')
                        return
                    if line == b'.\r\n':
                        break
                    content.extend(line[1:] if line.startswith(b'..') else line)
                MAIL.put(bytes(content))
                accepted = False
                reply(b'250 OK')
            elif command == b'quit':
                reply(b'221 Bye')
                return
            elif command == b'noop':
                reply(b'250 OK')
            else:
                reply(b'502 Unsupported command')


class Markup(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.logo = False

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            self.links.append(dict(attrs).get('href', ''))
        if tag == 'img' and 'apparition-logo-email.png' in dict(attrs).get('src', ''):
            self.logo = True


def inspect_mail(raw, subject, kind, callback):
    message = BytesParser(policy=default).parsebytes(raw)
    check(str(message['Subject']) == subject, 'subject mismatch')
    sections = [m.get_content() for m in message.walk() if m.get_content_type() == 'text/html']
    check(len(sections) == 1, 'expected exactly one HTML body')
    html = sections[0]
    parser = Markup()
    parser.feed(html)
    parser.close()
    check(parser.logo and '{{' not in html, 'missing logo or unresolved variable')
    targets = [urlsplit(link) for link in parser.links if link.startswith(AUTH + '/verify?')]
    check(len(targets) == 1 and html.count(AUTH + '/verify?') == 1, 'expected one direct verification link')
    target = targets[0]
    query = parse_qs(target.query)
    check(target.path == '/verify' and not target.fragment and len(query.get('token', [])) == 1,
          'token path or parameter invalid')
    check(query.get('redirect_to') == [callback], 'account callback changed')
    types = ('signup', 'email') if kind == 'confirmation' else ('recovery',)
    check(query.get('type') in [[t] for t in types], 'unexpected link type')
    return target.path + '?' + target.query


def request(path, payload=None, token=None):
    # Fixed loopback endpoint. Never follow a Location header or load email assets.
    conn = HTTPConnection(IP, PORT, timeout=12)
    try:
        headers = {'Content-Type': 'application/json', 'X-Supabase-Api-Version': '2024-01-01'}
        if token:
            headers['Authorization'] = 'Bearer ' + token
        if path.startswith('/verify?'):
            headers['Accept'] = 'text/html'
        conn.request('POST' if payload is not None else 'GET', path,
                     None if payload is None else json.dumps(payload), headers)
        response = conn.getresponse()
        body = response.read()
        if path.startswith('/verify?'):
            check(response.status in (302, 303), 'verification redirect missing')
            return response.getheader('Location')
        check(200 <= response.status < 300, 'Auth HTTP ' + str(response.status))
        return json.loads(body or b'{}')
    finally:
        conn.close()


def exercise(kind, subject, callback):
    global stage
    stage = kind + ' request'
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
    payload = {'email': RECIPIENT, 'code_challenge': challenge, 'code_challenge_method': 's256'}
    route = '/recover'
    if kind == 'confirmation':
        payload['password'] = secrets.token_urlsafe(30) + 'F1!'
        route = '/signup'
    response = request(route + '?' + urlencode({'redirect_to': callback}), payload)
    check(not response.get('access_token'), 'pending action unexpectedly signed in')
    stage = kind + ' SMTP and template rendering'
    link = inspect_mail(MAIL.get(timeout=8), subject, kind, callback)
    check('/' + kind + '.html' in FETCHED, 'custom template was not fetched')
    stage = kind + ' verification'
    redirect = urlsplit(request(link))
    codes = parse_qs(redirect.query).get('code', [])
    check(redirect._replace(query='', fragment='').geturl() == callback and len(codes) == 1,
          'expected account callback with one code')
    stage = kind + ' session exchange'
    result = request('/token?grant_type=pkce', {'auth_code': codes[0], 'code_verifier': verifier})
    profile = request('/user', token=result['access_token'])
    check(profile.get('email') == RECIPIENT and profile.get('email_confirmed_at'), 'unexpected test identity')
    print('PASS', kind, 'custom subject, branded HTML, single verification link, PKCE and confirmed identity')
    return profile['id']


def main():
    global stage
    name, image = sys.argv[1:]
    subjects = json.loads((ROOT / 'subjects.json').read_text())
    with ThreadingHTTPServer((IP, 0), Templates) as http, socketserver.ThreadingTCPServer((IP, 0), Mailbox) as smtp:
        base = f'http://{IP}:{http.server_port}'
        callback = base + '/account/'
        config = {
            'GOTRUE_API_HOST': IP, 'GOTRUE_API_PORT': str(PORT), 'API_EXTERNAL_URL': AUTH,
            'GOTRUE_DB_DRIVER': 'postgres', 'GOTRUE_DB_NAMESPACE': 'auth',
            'GOTRUE_DB_DATABASE_URL': os.environ['GOTRUE_DB_DATABASE_URL'],
            'GOTRUE_JWT_SECRET': os.environ['GOTRUE_JWT_SECRET'],
            'GOTRUE_JWT_AUD': 'authenticated', 'GOTRUE_JWT_DEFAULT_GROUP_NAME': 'authenticated',
            'GOTRUE_SITE_URL': base + '/', 'GOTRUE_URI_ALLOW_LIST': callback,
            'GOTRUE_EXTERNAL_EMAIL_ENABLED': 'true', 'GOTRUE_DISABLE_SIGNUP': 'false',
            'GOTRUE_MAILER_AUTOCONFIRM': 'false', 'GOTRUE_SMTP_ADMIN_EMAIL': 'auth@example.test',
            'GOTRUE_SMTP_HOST': IP, 'GOTRUE_SMTP_PORT': str(smtp.server_address[1]),
            'GOTRUE_SMTP_SENDER_NAME': 'Apparition Instruments', 'GOTRUE_SMTP_MAX_FREQUENCY': '1s',
            'GOTRUE_RATE_LIMIT_EMAIL_SENT': '10',
        }
        for kind in ('confirmation', 'recovery'):
            path = '/' + kind + '.html'
            BODIES[path] = (ROOT / 'templates' / path[1:]).read_bytes()
            config['GOTRUE_MAILER_TEMPLATES_' + kind.upper()] = base + path
            config['GOTRUE_MAILER_SUBJECTS_' + kind.upper()] = subjects[kind]
            config['GOTRUE_MAILER_URLPATHS_' + kind.upper()] = '/verify'
        for srv in (http, smtp):
            threading.Thread(target=srv.serve_forever, daemon=True).start()
        stage = 'local Auth readiness'
        command = ['docker', 'run', '-d', '--name', name, '--network', 'host', '--cap-drop', 'ALL',
                   '--security-opt', 'no-new-privileges', '--log-driver', 'none']
        for key in config:
            command.extend(['-e', key])
        subprocess.run(command + [image], env={**os.environ, **config}, stdout=subprocess.DEVNULL, check=True)
        for _ in range(40):
            try:
                request('/health')
                break
            except (OSError, RuntimeError):
                time.sleep(1)
        else:
            raise RuntimeError('local Auth failed to start')
        first = exercise('confirmation', subjects['confirmation'], callback)
        time.sleep(1.25)
        second = exercise('recovery', subjects['recovery'], callback)
        check(first == second and MAIL.empty(), 'unexpected identity or duplicate delivery')


if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        # Never put tokens, passwords, message content or provider responses in CI logs.
        reason = str(exc) if type(exc) is RuntimeError else type(exc).__name__
        sys.exit(f'FAIL {stage} ({reason})')
