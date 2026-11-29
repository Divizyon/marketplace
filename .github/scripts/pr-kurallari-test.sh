#!/usr/bin/env bash
# pr-kurallari.sh için yerel test (Git Bash / macOS / Linux). Çalıştır: bash .github/scripts/pr-kurallari-test.sh
# Her satır: beklenen (GEC|KAL) | komut | BASE | TITLE veya HEAD | AUTHOR | HEAD_REPO
set -uo pipefail

DIZIN="$(cd "$(dirname "$0")" && pwd)"
BETIK="$DIZIN/pr-kurallari.sh"
REPO="Divizyon/marketplace"
DB="dependabot[bot]"

basarili=0
basarisiz=0

dene() {
  local beklenen="$1" komut="$2" base="$3" deger="$4" author="${5:-gelistirici}" head_repo="${6:-$REPO}"
  local cikti kod
  if [[ "$komut" == "baslik" ]]; then
    cikti=$(TITLE="$deger" BASE="$base" AUTHOR="$author" bash "$BETIK" baslik 2>&1); kod=$?
  else
    cikti=$(HEAD="$deger" BASE="$base" AUTHOR="$author" HEAD_REPO="$head_repo" REPO="$REPO" bash "$BETIK" dal 2>&1); kod=$?
  fi
  local sonuc="KAL"; [[ $kod -eq 0 ]] && sonuc="GEC"
  if [[ "$sonuc" == "$beklenen" ]]; then
    basarili=$((basarili + 1)); printf 'ok    %-4s %-6s %-5s %s\n' "$beklenen" "$komut" "$base" "$deger"
  else
    basarisiz=$((basarisiz + 1)); printf 'HATA  beklenen=%s gelen=%s %s %s %s\n      %s\n' "$beklenen" "$sonuc" "$komut" "$base" "$deger" "$cikti"
  fi
}

echo "== pr-baslik · hedef dev"
dene GEC baslik dev "CU-z8r3fe7ztc: Giriş sayfası eklendi"
dene GEC baslik dev "CU-86c1abcd: Vitrin araması"
dene GEC baslik dev "CU-tbd: Repo kurulumu"
dene KAL baslik dev "CU-Z8R3: Büyük harfli ID"
dene KAL baslik dev "CU-z8r3fe7ztc Giriş sayfası"          # iki nokta yok
dene KAL baslik dev "CU-z8r3fe7ztc:Giriş sayfası"          # boşluk yok
dene KAL baslik dev "CU-z8r3fe7ztc: "                      # açıklama yok
dene KAL baslik dev "cu-z8r3fe7ztc: küçük önek"
dene KAL baslik dev "Giriş sayfası eklendi"
dene KAL baslik dev "Yayın: 2026-12-02"                    # yayın başlığı dev'e değil
dene KAL baslik dev "feat: login"
dene GEC baslik dev "Bump next from 16.4.6 to 16.4.7" "$DB" # Dependabot muaf
dene GEC baslik dev "Bump the npm-minor-patch group with 3 updates" "$DB"
dene KAL baslik dev "Bump next from 16.4.6 to 16.4.7"       # insan açtıysa muaf değil

echo "== pr-baslik · hedef main"
dene GEC baslik main "Yayın: 2026-12-02"
dene KAL baslik main "Yayın: 2026-12-2"
dene KAL baslik main "Yayın: 02.12.2026"
dene KAL baslik main "Yayın: 2026-12-02 iskelet"            # sonda ek metin yok
dene KAL baslik main "Yayin: 2026-12-02"                    # ı/i farkı
dene KAL baslik main "CU-z8r3fe7ztc: Giriş sayfası"
dene KAL baslik prod "Yayın: 2026-12-02"                    # prod dalı yok

echo "== pr-dal · hedef dev"
dene GEC dal dev "feature/CU-z8r3fe7ztc-giris-sayfasi"
dene GEC dal dev "feature/CU-tbd-repo-kurulumu"
dene GEC dal dev "hotfix/CU-86c1abcd-vitrin-404"
dene KAL dal dev "feature/giris-sayfasi"                    # ID yok
dene KAL dal dev "feature/CU-z8r3fe7ztc"                    # kısa ad yok
dene KAL dal dev "feat/CU-z8r3fe7ztc-giris"
dene KAL dal dev "test/deneme-pr"
dene KAL dal dev "main"
dene KAL dal dev "bugfix/CU-z8r3fe7ztc-x"
dene GEC dal dev "dependabot/npm_and_yarn/dev/npm-minor-patch-3e8750cef3" "$DB"
dene GEC dal dev "dependabot/github_actions/dev/actions-all-aae4f8fe7f" "$DB"
dene KAL dal dev "dependabot/npm_and_yarn/sahte" "gelistirici"  # insan dependabot/ dalı açamaz

echo "== pr-dal · hedef main"
dene GEC dal main "dev"
dene KAL dal main "feature/CU-z8r3fe7ztc-giris-sayfasi"
dene KAL dal main "hotfix/CU-86c1abcd-vitrin-404"
dene KAL dal main "dev" "gelistirici" "baskasi/marketplace"    # fork'taki dev dalı
dene KAL dal main "dependabot/npm_and_yarn/dev/x" "$DB"

echo
echo "Sonuç: $basarili geçti, $basarisiz hatalı"
[[ $basarisiz -eq 0 ]]
