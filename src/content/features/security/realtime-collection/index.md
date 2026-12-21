---
title: "에이전트 없는 실시간 수집 — 생기자마자 서버 밖으로"
slug: "realtime-collection"
project: "security"
order: 1
domain: "수집"
keywords: ["에이전트 없는 실시간 수집","가짜 로그 거르기","즉시 방식 자동 전환","설치 전 건수 세기"]
evidence: ["tested","measured"]
draft: false
cover: null
notionEditedAt: "2026-12-17"
description: null
glance: {"headline":"에이전트를 깔지 않고, 서버의 보안 기록이 생기자마자 서버 밖에 가 있게 했다","problem":["정해진 시간마다 지난 로그를 가져오는 방식은, 수집 사이에 침입자가 로그를 지우면 그 사이에 한 일을 잃는다.","서버에 늘 떠 있는 root 에이전트를 두거나, 분석 노드 쪽 포트를 열고 원본 로그를 내보내는 방법은 피하고 싶었다."],"solution":["분석 노드가 SSH 로 붙어 있는 동안 새 기록을 바로 받고, 서버에서 해석하고 가린 사건만 내보낸다.","파일 감시 한도가 찬 서버에서는 같은 연결 안에서 2초 확인으로 넘어가고, 로그를 쓴 쪽이 꾸밀 수 없는 칸으로 가짜 sshd 기록을 거른다."],"result":["깔기 전에 7일치를 세어 기준을 고쳐, 매번 거짓 경고로 떴을 63줄을 미리 없앴다.","시험 서버에서 시험 로그인이 바로 도착했고, 첫 대조에서 실시간 사건 14건 중 사라진 것은 0건이었다."]}
leadFigure: {"light":"/content-assets/security/realtime-collection/diagram-2.light.svg","dark":"/content-assets/security/realtime-collection/diagram-2.dark.svg","alt":"붙어 있으면서 받는 쪽을 골랐다 다이어그램"}
---

## 정기 수집의 빈틈

이 도구는 서버의 로그와 상태를 **읽기만** 해서 공격 정황을 찾는다. 감시하는 서버에는 늘 떠 있는 프로그램을 두지 않는다. 다른 VM 의 **분석 노드**가 SSH 로 붙을 때만 서버의 수집기가 돌아 보안 기록을 넘긴다. 침입자가 서버를 장악하면 서버 안의 로그와 도구는 믿을 수 없으므로, 판정은 서버 밖에서 한다.

처음에는 정해진 시간마다 붙어 <strong>지난 구간의 로그를 가져왔다.</strong> 그런데 수집과 수집 사이에 침입자가 로그를 지우면, 다음 수집에서 로그가 사라진 것은 알아도 그 사이에 무엇을 했는지는 이미 없다.

<figure class="diagram"><img src="/content-assets/security/realtime-collection/diagram-1.light.svg" alt="정기 수집의 빈틈 다이어그램" class="diagram-light" loading="lazy" decoding="async"><img src="/content-assets/security/realtime-collection/diagram-1.dark.svg" alt="정기 수집의 빈틈 다이어그램" class="diagram-dark" loading="lazy" decoding="async"></figure>

수집 간격을 10분으로 줄여도 빈틈은 남는다. 그래서 목표를 바꿨다. <strong>보안 기록이 생기자마자 서버 밖에 가 있게 하기.</strong>

---

## 붙어 있으면서 받는 쪽을 골랐다

기록을 생기자마자 서버 밖으로 옮기는 길은 세 갈래다.

<figure class="diagram"><img src="/content-assets/security/realtime-collection/diagram-2.light.svg" alt="붙어 있으면서 받는 쪽을 골랐다 다이어그램" class="diagram-light" loading="lazy" decoding="async"><img src="/content-assets/security/realtime-collection/diagram-2.dark.svg" alt="붙어 있으면서 받는 쪽을 골랐다 다이어그램" class="diagram-dark" loading="lazy" decoding="async"></figure>

<div class="table-wrap">

| 고르지 않은 안             | 이유                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| ① 상주 에이전트 (Wazuh 같은) | 기록을 바로 보내는 점은 가장 낫다. 하지만 서버에 늘 떠 있는 root 프로그램을 꺼리는 서버 관리자가 있고, 직접 만들면 상주 프로그램의 관리 · 업데이트까지 떠안는다         |
| ② 서버가 밀어 보내기         | 틈이 거의 없고, 분석 노드가 꺼져도 쌓아 뒀다 보낼 수 있다. 하지만 분석 노드 쪽 포트를 열어야 하고, 원본 로그 줄이 그대로 나가고, 서버마다 설정 · 재시작 · 인증서가 필요하다 |
| 수집 간격만 줄이기           | 빈틈이 줄 뿐 없어지지 않는다                                                                                        |

</div>

③ 은 포트를 열지 않는다. 서버에서 로그를 해석하고 가린 **사건만** 내보내고, 원본 로그 줄은 서버 밖으로 나가지 않는다. 예를 들어 없는 계정 이름은 가려서 보낸다. 아이디 칸에 비밀번호를 잘못 치는 사람이 있어서다. 실시간 수신을 켜는 데 서버 쪽에서 할 일은 수집기 파일을 바꾸는 것뿐이다.

연결은 1시간마다 일부러 끊고 다시 붙는다. 오래 사는 root 프로세스를 만들지 않으려는 것이다 — 그러면 사실상 상주 에이전트가 된다. 다시 붙을 때마다 접속 제한을 새로 통과하고, 다시 붙는 몇 초는 받지 못한 구간으로 기록한다. 수집이 끊기는 것 자체도 경고로 삼았다. 붙어 있는 동안 생존 신호를 보내고, 끊기면 알린다.

---

## sshd 기록은 sshd 만 쓰는 게 아니었다

journal 에서 sshd 기록을 고를 때는 흔히 로그를 쓴 프로그램이 **스스로 적는 이름표**로 거른다. 그런데 이 이름표는 쓰는 쪽이 정한다. 일반 사용자도 `logger -t sshd "Accepted password for root …"` 처럼 sshd 인 척하는 로그인 성공 줄을 쓸 수 있다.

그래서 **journald 가 직접 붙이는 칸**으로 골랐다. 커널이 확인한 사용자 번호와 프로그램 이름이다. 처음 기준은 "root 가 쓴 sshd 줄만 진짜"였다. 깔기 전에 시험 서버의 7일치를 이 두 칸으로 **세어만** 봤다.

<div class="table-wrap">

| 쓴 사용자 · 프로그램          | 7일 건수  | 뜻                                     |
| --------------------- | ------ | ------------------------------------- |
| root · sshd 계열        | 나머지 전부 | 진짜 sshd                               |
| 일반 사용자 · sshd-session | 63     | 로그인 뒤 그 사용자 권한으로 내려간 sshd 의 '연결 끊김' 줄 |
| root · 이름 없음          | 10     | 너무 빨리 끝나 이름을 못 붙인 root 프로세스           |
| 그 밖                   | 0      | 가짜 기록 없음                              |

</div>

처음 기준대로 깔았다면 63줄이 매번 가짜 sshd 기록 경고로 떴고, 이름 없는 10줄은 버려졌을 것이다. 그래서 기준을 고쳤다.

<figure class="diagram"><img src="/content-assets/security/realtime-collection/diagram-3.light.svg" alt="sshd 기록은 sshd 만 쓰는 게 아니었다 다이어그램" class="diagram-light" loading="lazy" decoding="async"><img src="/content-assets/security/realtime-collection/diagram-3.dark.svg" alt="sshd 기록은 sshd 만 쓰는 게 아니었다 다이어그램" class="diagram-dark" loading="lazy" decoding="async"></figure>

일반 사용자 권한의 sshd 줄이 로그인 성공 · 실패를 말하면 가짜로 본다. 사용자 권한으로 내려간 sshd 는 그런 줄을 쓰지 않고, 프로그램 이름은 일반 사용자도 바꿀 수 있어서다.

---

## 즉시 수신이 끝나 버리면 2초 확인으로

실시간 수신은 처음에 `journalctl -f`(새 기록이 생기면 바로 깨어나 읽는 방식)로 만들었다. 시험 서버에서 돌리자 붙어 있어야 할 수집기가 곧바로 끝났다.

- 수집기는 journalctl 이 스스로 끝났다는 것만 남겼다. **journalctl 의 오류 메시지를 버리게 짜 둔 탓**에 원인이 보이지 않았다.
- 같은 명령을 서버에서 직접 돌리자 메시지가 나왔다. 파일 감시 자리가 모자란다는 것이었다.
- `-f` 는 새 기록을 기다리려고 리눅스의 <strong>파일 감시(inotify)</strong>를 하나 쓴다. 이 수는 사용자마다 한도가 있고, 그 서버에서는 이미 차 있었다. 공격 정황이 아니라 자원 한도 문제였다.

대응은 **서버 설정에 기대지 않는 것**이었다. 한도를 늘려 달라고만 하면, 늘릴 수 없는 서버나 나중에 다시 차는 서버에서는 실시간 수신이 멈춘다.

<figure class="diagram"><img src="/content-assets/security/realtime-collection/diagram-4.light.svg" alt="즉시 수신이 끝나 버리면 2초 확인으로 다이어그램" class="diagram-light" loading="lazy" decoding="async"><img src="/content-assets/security/realtime-collection/diagram-4.dark.svg" alt="즉시 수신이 끝나 버리면 2초 확인으로 다이어그램" class="diagram-dark" loading="lazy" decoding="async"></figure>

- 넘어갈 때는 직전 구간을 겹쳐 다시 읽고, 이미 보낸 기록은 journal 안 위치로 만든 식별자로 걸러 **한 번만** 보낸다.
- 한도가 늘어난 서버는 늦어도 1시간 안에 즉시 방식으로 돌아오고, 다시 차면 또 2초 확인으로 넘어간다.
- journalctl 이 연달아 실패하면 오류 메시지를 요약에 담아 끝낸다. 원인을 못 보는 일이 다시 없게 했다.

간격은 한 번 읽는 비용을 재어 보고 2초로 두었다. 시험 서버에서 조용한 시간에 sshd 기록 5초 치를 한 번 읽는 데 실제 10ms, CPU 약 8ms 가 들었다.

<div class="table-wrap">

| 간격 | 하루 실행   | 하루 CPU (한 번 8ms) | 코어 하나 대비 |
| -- | ------- | ---------------- | -------- |
| 2초 | 43,200번 | 약 6분             | 약 0.4%   |
| 1초 | 86,400번 | 약 12분            | 약 0.8%   |

</div>

1초로 줄여도 부담은 작지만 얻는 것도 거의 없다. 사람이 손으로 로그를 지운다면 수십 초는 걸리니 2초로도 잡히고, 1초 안에 지우는 자동 스크립트는 1초로도 못 잡는다. 그 틈은 간격을 줄여서가 아니라, 기록되는 순간 받는 즉시 방식이 메운다.

---

## 받은 기록으로 하는 판정

실시간으로 받은 사건은 다음 정기 수집 때 서버의 journal 과 맞춰 본다.

<figure class="diagram"><img src="/content-assets/security/realtime-collection/diagram-5.light.svg" alt="받은 기록으로 하는 판정 다이어그램" class="diagram-light" loading="lazy" decoding="async"><img src="/content-assets/security/realtime-collection/diagram-5.dark.svg" alt="받은 기록으로 하는 판정 다이어그램" class="diagram-dark" loading="lazy" decoding="async"></figure>

받았는데 서버에 없으면 **사라진 기록** 경고를 낸다. 누가 지웠을 수 있다는 뜻이고, 지워진 사건도 판정에 그대로 쓴다. 생존 신호가 끊기면 실시간 수신 끊김을, 위 기준에 걸린 줄은 가짜 sshd 기록을 낸다.

---

## 확인

<div class="table-wrap">

| 확인한 것                   | 방법                                        | 결과                                                                                    |
| ----------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------- |
| 가짜 sshd 기준              | 깔기 전 시험 서버 7일치를 두 칸으로 세기                  | 처음 기준이었다면 매번 경고였을 63줄과 버려졌을 10줄을 찾아 기준을 고쳤다                                           |
| 즉시 수신                   | 시험 서버에 깔고 시험 로그인 (서버 관리자가 파일 감시 한도를 늘린 뒤) | 시험 로그인이 바로 도착했다. 받기 시작한 뒤 첫 대조에서 실시간 사건 14건 중 서버에서 사라진 것은 0건으로, 지운 것이 없을 때 거짓 경고가 없었다 |
| 2초 확인으로 넘어가기 · 한 번만 보내기 | 가짜 journal · 가짜 시계를 쓴 자동 테스트              | 통과                                                                                    |
| 사라진 기록 · 가짜 sshd 기록 판정  | 자동 테스트                                    | 통과                                                                                    |
| 2초 확인 비용                | 시험 서버에서 한 번 읽기                            | 실제 10ms · CPU 약 8ms                                                                   |

</div>
