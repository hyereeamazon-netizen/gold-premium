# 금 프리미엄

KRX 금 시세와 국제 금 환산가를 비교하고, 정한 %에 도달하면 휴대폰으로 알립니다.

- 화면: GitHub Pages (`docs` 폴더)
- 확인과 알람: GitHub Actions (`.github/workflows/check.yml`), 평일 장중 약 5분마다
- 시세 결과: `data` 브랜치의 `data.json`

## 설정 (Settings)
1. **Pages**: Source `Deploy from a branch`, Branch `main`, 폴더 `/docs`
2. **Secrets and variables > Actions > Secrets**: `NTFY_TOPIC` = 추측하기 어려운 ntfy 주제 이름
3. **Secrets and variables > Actions > Variables**: `ALERT_LOW` (이하 %), `ALERT_HIGH` (이상 %). 하나만 넣어도 됩니다.

테스트 알람: Actions > 금 프리미엄 확인 > Run workflow > "테스트 알람 보내기" 체크

## 알아둘 점
- 공개 저장소이므로 화면과 알람 기준은 누구나 볼 수 있습니다. ntfy 주제 이름은 비밀 값에만 넣으세요.
- GitHub 예약 실행은 늦어지거나 건너뛸 수 있습니다.
- 저장소에 60일간 활동이 없으면 GitHub가 예약 실행을 멈출 수 있습니다. Actions 화면에서 다시 켤 수 있습니다.
- 국제 금은 COMEX 선물(GC=F) 기준이고, 시세는 네이버와 Yahoo의 비공식 주소를 씁니다.
