#!/usr/bin/env python3
"""Vérifie les contrastes de couleurs de l'app (WCAG 2.2), en lisant les
variables CSS directement dans site/index.html, pour le thème clair et le
thème sombre. Lancement : python3 tests/test-contrastes.py
Code de sortie non nul si un seul critère AA échoue."""
import re, sys, os

HTML = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site', 'index.html')
c = open(HTML, encoding='utf-8').read()

def variables(bloc):
    return {k: v.strip() for k, v in re.findall(r'(--[\w-]+):\s*([^;]+);', bloc)}

clair = variables(re.search(r':root \{(.*?)\n  \}', c, re.S).group(1))
sombre = dict(clair)
sombre.update(variables(re.search(r'@media \(prefers-color-scheme: dark\) \{\s*:root \{(.*?)\}', c, re.S).group(1)))

def lum(h):
    h = h.lstrip('#'); r, g, b = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    f = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)

def ratio(a, b):
    x, y = sorted([lum(a), lum(b)], reverse=True)
    return (x + 0.05) / (y + 0.05)

# (libellé, avant-plan, arrière-plan, seuil AA, seuil AAA ou None pour un composant)
TEXTE, COMPOSANT = (4.5, 7), (3, None)
CRITERES = [
    ("Texte sur le fond",                          '--text', '--bg', *TEXTE),
    ("Texte sur une carte",                        '--text', '--surface', *TEXTE),
    ("Texte secondaire sur le fond",               '--muted', '--bg', *TEXTE),
    ("Texte secondaire sur une carte",             '--muted', '--surface', *TEXTE),
    ("Heures sur le fond de discussion",           '--muted', '--chat-bg', *TEXTE),
    ("Liens et onglet actif sur une carte",        '--green', '--surface', *TEXTE),
    ("Liens sur le fond",                          '--green', '--bg', *TEXTE),
    ("Noms et « Transformer » sur la discussion",  '--green', '--chat-bg', *TEXTE),
    ("Texte des boutons principaux",               '--sur-principal', '--principal', *TEXTE),
    ("Texte des boutons rouges et pastilles",      '--sur-danger', '--danger', *TEXTE),
    ("Messages d'erreur et « Supprimer »",         '--danger', '--surface', *TEXTE),
    ("Pastille Propose",                           '--green-text', '--green-light', *TEXTE),
    ("Pastille Cherche",                           '--amber-text', '--amber-light', *TEXTE),
    ("Mode simplifié : bouton plein sur une annonce Propose", '--principal', '--green-light', *COMPOSANT),
    ("Mode simplifié : bouton plein sur une annonce Cherche", '--principal', '--amber-light', *COMPOSANT),
    ("Bulle reçue",                                '--bubble-other-text', '--bubble-other', *TEXTE),
    ("Bulle envoyée",                              '--bubble-me-text', '--bubble-me', *TEXTE),
    ("Messages flottants (toasts)",                '--bg', '--text', *TEXTE),
    ("Bord des champs sur une carte",              '--bord-champ', '--surface', *COMPOSANT),
    ("Bord des champs sur le fond",                '--bord-champ', '--bg', *COMPOSANT),
    ("Bord de la bulle « trajet plus en ligne »",  '--bord-champ', '--chat-bg', *COMPOSANT),
    ("« Correspond à mes critères », Propose",    '--green-text', '--surface', *TEXTE),
    ("« Correspond à mes critères », Cherche",    '--amber-text', '--surface', *TEXTE),
    ("Anneau de mise en avant, Propose",          '--green-text', '--bg', *COMPOSANT),
    ("Anneau de mise en avant, Cherche",          '--amber-text', '--bg', *COMPOSANT),
    ("Interrupteur éteint",                        '--bord-champ', '--surface', *COMPOSANT),
    ("Interrupteur allumé",                        '--principal', '--surface', *COMPOSANT),
    ("Contour de focus sur le fond",               '--focus', '--bg', *COMPOSANT),
    ("Contour de focus sur une carte",             '--focus', '--surface', *COMPOSANT),
    ("Contour de focus sur la discussion",         '--focus', '--chat-bg', *COMPOSANT),
    ("Bande Propose sur une carte",                '--green-text', '--surface', *COMPOSANT),
    ("Bande Cherche sur une carte",                '--amber-text', '--surface', *COMPOSANT),
]

echecs = 0
for nom, V in (("clair", clair), ("sombre", sombre)):
    aa = aaa = n_aaa = 0
    print(f"\nThème {nom}")
    for lib, fg, bg, s1, s3 in CRITERES:
        r = ratio(V[fg], V[bg])
        ok_aa = r >= s1
        aa += ok_aa
        if s3:
            n_aaa += 1; aaa += r >= s3
        niveau = ('AAA' if s3 and r >= s3 else 'AA ') if ok_aa else 'ÉCHEC'
        if not ok_aa: echecs += 1
        print(f"  {niveau:5} {r:5.2f}:1  {lib}")
    print(f"  → AA {aa}/{len(CRITERES)}, textes en AAA {aaa}/{n_aaa}")

print(f"\nRÉSULTAT : {'tous les critères AA sont respectés' if not echecs else f'{echecs} échec(s) AA'}")
sys.exit(1 if echecs else 0)
