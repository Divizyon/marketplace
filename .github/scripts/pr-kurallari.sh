#!/usr/bin/env bash
# PR başlığı ve kaynak dal kuralları (Sahibi: DevOps).
# CI'daki `pr-baslik` ve `pr-dal` job'ları bu betiği çalıştırır; aynı betik yerelde
# `.github/scripts/pr-kurallari-test.sh` ile örnek listelere karşı test edilir.
#
# Kullanım: pr-kurallari.sh baslik|dal
# Girdiler ortam değişkeniyle verilir (başlık betiğe gömülmez: komut enjeksiyonu önlemi):
#   TITLE      PR başlığı
#   BASE       hedef dal (dev | main)
#   HEAD       kaynak dal
#   AUTHOR     PR'ı açan hesap (Dependabot: dependabot[bot])
#   HEAD_REPO  kaynak dalın reposu (owner/repo)
#   REPO       bu repo (owner/repo)
set -uo pipefail

KOMUT="${1:-}"
TITLE="${TITLE:-}"
BASE="${BASE:-}"
HEAD="${HEAD:-}"
AUTHOR="${AUTHOR:-}"
HEAD_REPO="${HEAD_REPO:-}"
REPO="${REPO:-}"

DEPENDABOT="dependabot[bot]"

gecti() { echo "Uygun: $1"; exit 0; }
kaldi() { echo "::error::$1"; exit 1; }

baslik() {
  if [[ "$AUTHOR" == "$DEPENDABOT" ]]; then
    gecti "Dependabot PR'ı, başlık denetimi atlandı ($TITLE)"
  fi
  case "$BASE" in
    dev)
      [[ "$TITLE" =~ ^CU-[a-z0-9]+:\ [^[:space:]].* ]] && gecti "$TITLE"
      kaldi "dev'e açılan PR'ın başlığı 'CU-<clickup-id>: Türkçe kısa açıklama' biçiminde olmalı. Gelen: $TITLE"
      ;;
    main)
      [[ "$TITLE" =~ ^Yayın:\ [0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] && gecti "$TITLE"
      kaldi "main'e açılan yayın PR'ının başlığı 'Yayın: YYYY-AA-GG' biçiminde olmalı. Gelen: $TITLE"
      ;;
    *)
      kaldi "Beklenmeyen hedef dal: $BASE (yalnızca dev ve main)"
      ;;
  esac
}

dal() {
  case "$BASE" in
    dev)
      [[ "$HEAD" =~ ^(feature|hotfix)/CU-[a-z0-9]+-[A-Za-z0-9._-]+$ ]] && gecti "$HEAD → dev"
      if [[ "$HEAD" == dependabot/* ]]; then
        [[ "$AUTHOR" == "$DEPENDABOT" ]] && gecti "$HEAD → dev (Dependabot)"
        kaldi "dependabot/ dalları yalnızca Dependabot tarafından açılabilir. Açan: $AUTHOR"
      fi
      kaldi "dev'e yalnızca feature/CU-<id>-<kisa-ad>, hotfix/CU-<id>-<kisa-ad> veya Dependabot dallarından PR açılır. Gelen: $HEAD"
      ;;
    main)
      [[ "$HEAD" == "dev" && "$HEAD_REPO" == "$REPO" ]] && gecti "dev → main"
      kaldi "main'e yalnızca bu reponun dev dalından yayın PR'ı açılır. Gelen: $HEAD_REPO:$HEAD"
      ;;
    *)
      kaldi "Beklenmeyen hedef dal: $BASE (yalnızca dev ve main)"
      ;;
  esac
}

case "$KOMUT" in
  baslik) baslik ;;
  dal) dal ;;
  *) echo "Kullanım: $0 baslik|dal" >&2; exit 2 ;;
esac
