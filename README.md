# KOSDAQ Weekly RSI Scanner

KOSDAQ 상장 종목 중에서 **주봉(1주) RSI**가 지정한 기간 동안 특정 값(기본 40) 이하로만 유지되는 종목을 검색합니다.

## 설치

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## 사용법

```bash
python kosdaq_rsi_scanner.py \
  --start 2023-01-01 \
  --end 2023-12-31 \
  --rsi-period 14 \
  --max-rsi 40
```

## 출력 예시

```
 code name ticker  max_rsi  min_rsi  weeks
 123456 종목명 123456.KQ     37.2     18.4     45
```

## 동작 방식

- KRX에서 KOSDAQ 종목 리스트를 내려받습니다.
- `yfinance`로 주봉 가격을 가져와 RSI를 계산합니다.
- 지정한 기간 내 RSI가 **한 번도** `max-rsi`를 넘지 않는 종목만 출력합니다.

> 참고: 네트워크 환경/데이터 제공자 상태에 따라 일부 종목 데이터가 없을 수 있습니다.
