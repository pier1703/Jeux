#!/usr/bin/env python3
"""Construit l'APK Android d'Urbs Nova sans le SDK Android.

Le manifeste binaire (AXML) et la table de ressources (resources.arsc) sont encodés ici.
Outils externes (Maven Central, voir build.sh) : classpath Android de Robolectric pour javac,
dx (DEX) et apksig (signature).
"""
import os, struct, subprocess, sys, zipfile, shutil, glob

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
PKG = 'fr.urbsnova.jeu'
VERSION_CODE, VERSION_NAME = 2, '0.2'
MIN_SDK, TARGET_SDK = 24, 34

# ---------- Pool de chaînes ----------
def string_pool(strings, utf8=True):
    data = bytearray(); offsets = []
    for s in strings:
        offsets.append(len(data))
        if utf8:
            b = s.encode('utf-8')
            for n in (len(s), len(b)):
                data += bytes([n]) if n < 0x80 else bytes([0x80 | (n >> 8), n & 0xFF])
            data += b + b'\0'
        else:
            u = s.encode('utf-16-le')
            data += struct.pack('<H', len(s)) + u + b'\0\0'
    while len(data) % 4: data += b'\0'
    hdr = 28; start = hdr + 4 * len(strings)
    size = start + len(data)
    return struct.pack('<HHIIIIII', 0x0001, hdr, size, len(strings), 0, 0x100 if utf8 else 0, start, 0) + \
        b''.join(struct.pack('<I', o) for o in offsets) + bytes(data)

# ---------- Manifeste binaire ----------
ANDROID_NS = 'http://schemas.android.com/apk/res/android'
ATTR = {'theme': 0x01010000, 'label': 0x01010001, 'icon': 0x01010002, 'name': 0x01010003, 'exported': 0x01010010,
        'launchMode': 0x0101001d, 'screenOrientation': 0x0101001e, 'configChanges': 0x0101001f,
        'minSdkVersion': 0x0101020c, 'versionCode': 0x0101021b, 'versionName': 0x0101021c,
        'targetSdkVersion': 0x01010270, 'allowBackup': 0x01010280, 'hardwareAccelerated': 0x010102d3}
T_REF, T_STR, T_DEC, T_HEX, T_BOOL = 0x01, 0x03, 0x10, 0x11, 0x12
CONFIG = 0x80 | 0x400 | 0x800 | 0x100 | 0x10 | 0x20 | 0x200 | 0x1000

def manifest_tree():
    A = lambda n, t, v: ('android', n, t, v)
    return ('manifest', [(None, 'package', T_STR, PKG), A('versionCode', T_DEC, VERSION_CODE), A('versionName', T_STR, VERSION_NAME)], [
        ('uses-sdk', [A('minSdkVersion', T_DEC, MIN_SDK), A('targetSdkVersion', T_DEC, TARGET_SDK)], []),
        ('application', [A('label', T_STR, 'Urbs Nova'), A('icon', T_REF, 0x7f010000), A('theme', T_REF, 0x0103000a),
                         A('hardwareAccelerated', T_BOOL, True), A('allowBackup', T_BOOL, True)], [
            ('activity', [A('name', T_STR, PKG + '.MainActivity'), A('exported', T_BOOL, True),
                          A('screenOrientation', T_DEC, 6), A('configChanges', T_HEX, CONFIG)], [
                ('intent-filter', [], [
                    ('action', [A('name', T_STR, 'android.intent.action.MAIN')], []),
                    ('category', [A('name', T_STR, 'android.intent.category.LAUNCHER')], []),
                ]),
            ]),
        ]),
    ])

def encode_axml(tree):
    # Les noms d'attributs Android viennent en tête du pool, dans l'ordre de la table des identifiants.
    attr_names, others = [], []
    def walk(node):
        tag, attrs, kids = node
        for ns, n, t, v in attrs:
            if ns and n not in attr_names: attr_names.append(n)
        others.append(tag)
        for ns, n, t, v in attrs:
            if not ns: others.append(n)
            if t == T_STR: others.append(v)
        for k in kids: walk(k)
    walk(tree)
    attr_names.sort(key=lambda n: ATTR[n])
    pool = list(attr_names)
    for s in ['android', ANDROID_NS] + others:
        if s not in pool: pool.append(s)
    idx = pool.index
    NO = 0xFFFFFFFF
    body = bytearray()
    body += struct.pack('<HHIII', 0x0100, 16, 24, 1, NO) + struct.pack('<II', idx('android'), idx(ANDROID_NS))
    def emit(node, line=[1]):
        tag, attrs, kids = node
        line[0] += 1
        enc = []
        for ns, n, t, v in sorted(attrs, key=lambda a: ATTR.get(a[1], 0x7fffffff) if a[0] else 0x7fffffff):
            raw = idx(v) if t == T_STR else NO
            data = idx(v) if t == T_STR else (0xFFFFFFFF if v is True else 0 if v is False else v)
            enc.append(struct.pack('<IIIHBBI', idx(ANDROID_NS) if ns else NO, idx(n), raw, 8, 0, t, data))
        attrs_b = b''.join(enc)
        body.extend(struct.pack('<HHIII', 0x0102, 16, 36 + len(attrs_b), line[0], NO))
        body.extend(struct.pack('<IIHHHHHH', NO, idx(tag), 20, 20, len(enc), 0, 0, 0) + attrs_b)
        for k in kids: emit(k)
        body.extend(struct.pack('<HHIII', 0x0103, 16, 24, line[0], NO) + struct.pack('<II', NO, idx(tag)))
    emit(tree)
    body += struct.pack('<HHIII', 0x0101, 16, 24, 1, NO) + struct.pack('<II', idx('android'), idx(ANDROID_NS))
    sp = string_pool(pool)
    rm = struct.pack('<HHI', 0x0180, 8, 8 + 4 * len(attr_names)) + b''.join(struct.pack('<I', ATTR[n]) for n in attr_names)
    content = sp + rm + bytes(body)
    return struct.pack('<HHI', 0x0003, 8, 8 + len(content)) + content

# ---------- Table de ressources : une seule ressource, @mipmap/ic_launcher ----------
def encode_arsc(icon_path):
    gpool = string_pool([icon_path])
    tpool = string_pool(['mipmap'], utf8=False)
    kpool = string_pool(['ic_launcher'], utf8=False)
    spec = struct.pack('<HHIBBHI', 0x0202, 16, 16 + 4, 1, 0, 0, 1) + struct.pack('<I', 0)
    config = struct.pack('<I', 64) + b'\0' * 60
    entries = struct.pack('<HHI', 8, 0, 0) + struct.pack('<HBBI', 8, 0, T_STR, 0)
    thdr = 20 + len(config)
    ttype = struct.pack('<HHIBBHII', 0x0201, thdr, thdr + 4 + len(entries), 1, 0, 0, 1, thdr + 4) + config + struct.pack('<I', 0) + entries
    phdr = 288
    name = PKG.encode('utf-16-le').ljust(256, b'\0')
    pkg_body = tpool + kpool + spec + ttype
    pkg = struct.pack('<HHII', 0x0200, phdr, phdr + len(pkg_body), 0x7f) + name + \
        struct.pack('<IIIII', phdr, 1, phdr + len(tpool), 1, 0) + pkg_body
    content = gpool + pkg
    return struct.pack('<HHII', 0x0002, 12, 12 + len(content), 1) + content

# ---------- Archive alignée ----------
def add(zf, name, data, stored=False):
    zi = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
    zi.compress_type = zipfile.ZIP_STORED if stored else zipfile.ZIP_DEFLATED
    if stored:  # aligne les données sur 4 octets (champ extra 0xD935, comme zipalign)
        off = zf.fp.tell() + 30 + len(name.encode())
        pad = (-(off + 6)) % 4
        zi.extra = struct.pack('<HHH', 0xD935, 2 + pad, 4) + b'\0' * pad
    zf.writestr(zi, data)

def run(cmd):
    print('$', ' '.join(cmd)); subprocess.run(cmd, check=True)

def main():
    deps = sys.argv[1]; out = os.path.join(HERE, 'build'); shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
    android_jar = glob.glob(os.path.join(deps, 'android-all-*.jar'))[0]
    # 1. Java -> classes -> DEX
    run(['javac', '-source', '8', '-target', '8', '-nowarn', '-Xlint:-options', '-cp', android_jar, '-d', os.path.join(out, 'classes'),
         os.path.join(HERE, 'src/fr/urbsnova/jeu/MainActivity.java')])
    run(['java', '-jar', os.path.join(deps, 'dalvik-dx-14.0.0_r21.jar'), '--dex', '--min-sdk-version=24',
         '--output=' + os.path.join(out, 'classes.dex'), os.path.join(out, 'classes')])
    # 2. APK non signé
    unsigned = os.path.join(out, 'unsigned.apk')
    icon = 'res/mipmap/ic_launcher.png'
    with zipfile.ZipFile(unsigned, 'w') as zf:
        add(zf, 'AndroidManifest.xml', encode_axml(manifest_tree()))
        add(zf, 'resources.arsc', encode_arsc(icon), stored=True)
        add(zf, icon, open(os.path.join(HERE, icon), 'rb').read(), stored=True)
        add(zf, 'classes.dex', open(os.path.join(out, 'classes.dex'), 'rb').read())
        files = ['index.html'] + [os.path.relpath(p, ROOT) for d in ('css', 'js', 'fonts') for p in glob.glob(os.path.join(ROOT, d, '**', '*'), recursive=True) if os.path.isfile(p)]
        for f in sorted(files):
            if f.endswith(('.txt', 'LICENSE')): continue
            add(zf, 'assets/' + f.replace(os.sep, '/'), open(os.path.join(ROOT, f), 'rb').read())
    # 3. Signature
    ks = os.path.join(deps, 'urbsnova.p12')
    if not os.path.exists(ks):
        run(['keytool', '-genkeypair', '-keystore', ks, '-storetype', 'PKCS12', '-storepass', 'urbsnova', '-alias', 'urbsnova',
             '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-dname', 'CN=Urbs Nova'])
    tools = os.path.join(out, 'tools'); apksig = os.path.join(deps, 'apksig-2.3.0.jar')
    run(['javac', '-nowarn', '-cp', apksig, '-d', tools, os.path.join(HERE, 'tools/Signer.java')])
    final = os.path.join(out, 'UrbsNova.apk')
    run(['java', '-cp', apksig + os.pathsep + tools, 'Signer', ks, 'urbsnova', 'urbsnova', unsigned, final])
    print('APK :', final, os.path.getsize(final), 'octets')

if __name__ == '__main__':
    main()
