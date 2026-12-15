---
title: "Istio xDS 전파 지연과 배포 중 503"
summary: "배포 중 일부 요청만 503이 난 원인을 따라가며, Envoy가 istiod에게 받는 설정(xDS)의 종류와 무거운 full push가 가벼운 주소록 갱신(EDS)을 늦추는 방식을 정리했다."
order: 2
studiedAt: "2026-12-15"
keywords: ["Istio", "Envoy", "xDS", "EDS", "headless Service"]
source:
  blog: "당근 기술 블로그"
  title: "배포 중 503에서 시작한 Istio xDS 전파 지연 개선기"
  url: "https://medium.com/daangn/%EB%B0%B0%ED%8F%AC-%EC%A4%91-503%EC%97%90%EC%84%9C-%EC%8B%9C%EC%9E%91%ED%95%9C-istio-xds-%EC%A0%84%ED%8C%8C-%EC%A7%80%EC%97%B0-%EA%B0%9C%EC%84%A0%EA%B8%B0-b134d4a80b01"
  author: "당근 SRE팀 클러스터 파트 Hun"
---

## 0. 글의 맥락 (세 줄)

**[글]** 한 API를 배포하거나 Karpenter가 노드를 비울 때, 그 API를 부르던 여러 서비스에 일부 요청만 503이 났습니다. 원인은 istiod의 작업 큐가 쓸데없는 full push로 막혀서, "내려간 Pod를 주소록에서 빼라"는 EDS가 Pod 종료보다 늦게 도착한 것이었습니다. 쓸데없는 full push를 만들던 두 원인(사이드카 컨트롤러의 순서 바뀐 저장, 메트릭 수집용 headless Service)을 없애자 설정 전송이 다시 빨라지고 503이 사라졌습니다.

### 읽으며 던진 질문

| 질문 | 정리한 곳 |
|---|---|
| kube-proxy 글과 이 글은 서로 다른 내용인가? | 5-1 |
| Istio가 뭐지? | 2-1, 2-2 |
| kube-proxy 글을 쓴 팀은 Istio를 안 쓰고 있었나? | 5-2 |
| Pod에서 Pod로 요청할 때 kube-proxy, 커널 규칙, istio-proxy, istiod는 어떤 흐름으로 동작하나? | 4장 |
| kube-proxy는 노드 레벨, Envoy는 Pod 레벨 문제라고 봐도 되나? | 5-3 |
| 클러스터가 뭐지? | 3-1 |
| Pod가 내려가면 그 노드의 kube-proxy가 컨트롤 플레인에 알리고, 다른 클러스터까지 전달되나? | 4-3 |
| "알파 → 트래픽이 적은 리전 → 큰 리전 → 한국 프로덕션"의 클러스터는 뭐지? | 3-2 |
| 당근 앱 기능은 클러스터의 Pod들로 이루어져 있나? | 3-3 |
| istiod는 왜 여러 대인가? | 2-4 |
| Istio와 istiod의 차이는? | 2-3 |
| 글에서 뭐가 문제였나? | 6장 |
| Karpenter, EDS, full push가 뭐지? | 7장 |
| 어떻게 해결했나? | 10장 |
| Sidecar, Go map이 뭐지? Go map은 목록을 저장해 둔 순서인가? | 8장 |
| 호출 대상 목록을 실제로 요청한 기록으로 정하나? 갱신 전에 다른 서비스를 부르면? | 8-3, 8-4 |
| headless Service가 뭐지? 왜 full push까지 필요하지? | 9장 |

---

## 1. 기본 용어

| 용어 | 뜻 |
|---|---|
| 서비스 메시 | 서비스끼리 주고받는 요청을 앱 코드 밖에서 관리해 주는 구조 |
| Istio | 대표적인 서비스 메시 **제품 전체** |
| istiod | Istio의 **컨트롤 플레인**. Envoy들에게 설정과 주소록을 나눠 줌 |
| istio-proxy | 앱 Pod 안에 붙는 **사이드카 컨테이너** 이름 |
| Envoy | istio-proxy 안에서 실제 요청을 받아 전달하는 **프록시 프로그램** |
| Istio 에이전트 (pilot-agent) | istio-proxy 안에서 istiod와 연결하고 인증서를 받아 Envoy에 넘기는 프로그램 |
| 사이드카 | 앱 컨테이너 옆에 붙어 다니는 보조 컨테이너 |
| **Sidecar** (대문자, Istio 리소스) | Envoy가 어떤 서비스의 설정을 받을지 범위를 정하는 설정 |
| xDS | Envoy가 istiod에게 설정을 받는 API의 총칭 |
| LDS / RDS / CDS / EDS | 리스너 / 라우트 / 클러스터(목적지 묶음) / 엔드포인트(Pod 주소 목록) 설정 |
| NDS | 이름 → IP 목록(DNS용)을 istio-agent에 보내는 xDS |
| PushContext | istiod가 서비스와 트래픽 규칙을 미리 정리해 둔 정리본 |
| EDS 증분 갱신 (`full=false`) | 정리본은 그대로 두고 주소 목록만 보내는 가벼운 갱신 |
| full push (`full=true`) | 정리본을 새로 만들고 모든 Envoy를 살펴 설정을 보내는 무거운 갱신 |
| headless Service | 대표 IP(ClusterIP) 없이 Pod IP 목록을 그대로 알려 주는 Service |
| `exportTo` | Service를 어느 네임스페이스의 Envoy에게 공개할지 정하는 설정. `"~"`는 아무에게도 공개 안 함 |
| Karpenter | 노드를 자동으로 늘리고 줄이는 도구 |
| 축출 (evict) | 노드를 비우려고 그 위의 Pod를 내리는 것 |
| preStop | 컨테이너가 종료되기 직전에 실행되는 단계. 보통 몇 초 기다리는 용도 |
| UF / URX | Envoy 응답 플래그. 목적지 연결 실패 / 재시도 한도 초과 |
| 컨트롤 플레인 | 클러스터의 두뇌. API 서버, etcd, 스케줄러, 컨트롤러 |
| 리전 / AZ | AWS 데이터센터가 모인 지역(서울 등) / 리전 안의 데이터센터 하나 |
| Go map | Go 언어의 키-값 저장소. **꺼내는 순서가 매번 다름** |

⚠️ **"클러스터"가 세 가지 뜻으로 쓰임**

| 어디서 | 뜻 |
|---|---|
| 쿠버네티스 클러스터 | 컨트롤 플레인 하나가 관리하는 노드 전체 |
| Aurora DB 클러스터 | Writer + Reader + 공유 볼륨을 묶은 DB 한 세트 |
| Envoy cluster | Envoy가 요청을 보낼 목적지 묶음 (예: trade-api의 Pod A, B, C). CDS로 전달 |

공통점은 "여러 개를 묶어 하나처럼 다룬다"는 것.

---

## 2. Istio 기본

### 2-1. Istio란: 서비스 메시

**[글]** 서비스끼리 주고받는 요청의 경로와 연결 보호를 관리하는 서비스 메시

**[배경]** 서비스가 수백 개면 모든 서비스에 공통으로 필요한 일이 있습니다.
- 상대 Pod 중 어디로 보낼지 고르기 (부하 분산)
- 실패하면 재시도, 오래 걸리면 끊기
- 통신 암호화와 상대 확인 (mTLS)
- 누가 누구를 몇 번 불렀는지 지표 남기기

서비스마다 코드로 짜면 제각각이 되니, Istio는 이 일을 **앱 코드 밖으로 빼서** 한 곳에서 관리하게 해 줍니다.

### 2-2. 구성: 본사와 기사

```
Istio (서비스 메시 전체)
├── 컨트롤 플레인: istiod             ← 본사. 클러스터에 몇 대
│     설정과 주소록을 계산해서 나눠 줌
│
└── 데이터 플레인: istio-proxy (Envoy) ← 기사. Pod마다 1개 (사이드카)
      실제 요청을 받아서 전달
```

```
┌─────────── 채팅 API Pod ────────────┐
│  [앱 컨테이너]  ──▶  [istio-proxy]  │ ──▶ 거래 API Pod
│   "trade-api로      (Envoy)         │
│    보내 줘"         주소록 보고     │
│                     A, B, C 중 하나 │
└─────────────────────────────────────┘
```

- 앱은 평소처럼 `trade-api`로 요청을 보냄
- Envoy가 가로채서 **자기 주소록**에서 Pod 하나를 골라 직접 보냄
- 주소록은 istiod가 쿠버네티스 EndpointSlice 변화를 보고 보내 줌 (EDS)

### 2-3. Istio와 istiod의 차이

**Istio는 제품 전체 이름, istiod는 그중 본사 역할 프로그램 하나.**

| 이름 | 무엇 | 어디에 | 몇 개 |
|---|---|---|---|
| Istio | 서비스 메시 제품 전체 | 클러스터 전체 | 1세트 |
| istiod | 컨트롤 플레인 프로그램 | 클러스터에 따로 떠 있는 Pod | 여러 대 |
| istio-proxy | 사이드카 컨테이너(상자) 이름 | 각 앱 Pod 안 | Pod마다 1개 |
| Envoy | istio-proxy 안의 프록시 프로그램 | istio-proxy 안 | Pod마다 1개 |

- **[배경]** istiod의 d는 데몬(daemon). 예전 Istio는 Pilot(설정 배포), Citadel(인증서), Galley(설정 검증)로 나뉘어 있었고 1.5부터 istiod 하나로 합쳐짐
- 지표 이름의 `pilot_` 접두어(`pilot_proxy_convergence_time`, `pilot_push_triggers`)가 그 흔적
- 이번 글의 문제는 "Istio 문제"라기보다 정확히는 **istiod 큐가 밀린 문제**

| | 쿠버네티스 기본 | Istio |
|---|---|---|
| 중앙에서 정보 관리 | API 서버 (컨트롤 플레인) | istiod |
| 현장에서 주소 변환 | kube-proxy (노드마다) | Envoy (Pod마다) |
| 주소록이 사는 곳 | 노드 커널 규칙 | Envoy 메모리 |

### 2-4. istiod는 왜 여러 대인가

**[글]** 운영 클러스터에서는 istiod 여러 대가 Envoy 연결을 나눠 맡음

이유 **[배경]**
1. **부하 분산:** istiod는 Envoy마다 연결 유지, 설정 계산, 인증서 발급을 함. 한 대로는 감당 못 함
2. **장애 대비:** 한 대가 죽어도 그쪽 Envoy들이 다른 istiod로 다시 연결. 업그레이드도 한 대씩

⚠️ **일을 나누는 방식이 중요**
- istiod들이 데이터를 나눠 갖는 게 아니라 **연결(Envoy)만 나눠 맡음**
- **[글]** istiod 여러 대가 같은 변경 이벤트를 각자 받음
- 모든 istiod가 클러스터 전체 상태를 지켜보고 **각자 전체 주소록**을 가짐

```
EndpointSlice 변경 1건
  ├──▶ istiod 1: 전체 정리 → 자기 Envoy들에 전송
  ├──▶ istiod 2: 똑같이 전체 정리 → 자기 Envoy들에 전송
  └──▶ … 나머지 istiod도 똑같이
```

→ 그래서 **쓸데없는 full push 하나도 istiod 모두가 처리**함
→ **[추정]** istiod 대수를 늘리는 건 해결책이 아님. 한 대가 맡는 Envoy는 줄지만 변경마다 전체를 다시 계산하는 일은 모두가 똑같이 해야 함

- **[배경]** Envoy는 istiod **Service 주소**로 접속 → kube-proxy 규칙이 istiod 중 한 대로 연결 → 연결을 계속 유지

---

## 3. 쿠버네티스 클러스터의 큰 그림

### 3-1. 클러스터란 **[배경]**

**쿠버네티스 하나가 관리하는 노드 전체.**

```
┌──────────────── 쿠버네티스 클러스터 1개 ────────────────┐
│  [컨트롤 플레인] ← 두뇌. 하나만 있음                    │
│    ├ API 서버   : 모든 요청을 받는 창구                 │
│    ├ etcd       : Service, Pod, EndpointSlice 등 저장   │
│    ├ 스케줄러   : 새 Pod를 어느 노드에 놓을지 결정      │
│    └ 컨트롤러   : EndpointSlice 갱신 등 자동 관리       │
│                                                         │
│  [노드 A]          [노드 B]          … 수백 대          │
│   ├ kube-proxy      ├ kube-proxy                        │
│   ├ Pod, Pod        ├ Pod, Pod                          │
│                                                         │
│  [istiod] ← 몇 대. 모든 Envoy에 주소록 배포             │
└─────────────────────────────────────────────────────────┘
```

| 단위 | 크기 | 비유 |
|---|---|---|
| Pod | 앱 하나 | 직원 |
| 노드 | 서버 한 대 | 지점 |
| 클러스터 | 노드 수백 대 + 컨트롤 플레인 | 회사 하나 (본사 = 컨트롤 플레인) |

- 같은 클러스터 안이라서 Pod끼리 Service 이름으로 바로 통신 가능
- kube-proxy와 istiod가 같은 API 서버를 지켜봄
- EKS = AWS가 컨트롤 플레인을 대신 운영해 주는 쿠버네티스. "EKS v1.34"는 컨트롤 플레인 버전

**노드 레벨 vs 클러스터 레벨**
- 노드 레벨: 노드 한 대 안에서 생기고 그 노드에만 영향 (예: 새 노드의 kube-proxy 첫 동기화)
- 클러스터 레벨: 클러스터 전체가 함께 쓰는 부품에서 생기고 전체에 영향 (예: istiod 큐 적체)

### 3-2. "알파 → 트래픽이 적은 리전 → 큰 리전 → 한국 프로덕션"

당근이 운영하는 **서로 다른 클러스터들을 위험이 작은 곳부터** 나열한 것.

| 단계 | 어떤 클러스터 | 실제 사용자 | 규모 |
|---|---|---|---|
| 알파 | 배포 전 검증 클러스터 **[글]** | 없음 | 작음 |
| 트래픽이 적은 리전 | 다른 지역의 실제 서비스 클러스터 중 작은 곳 | 있음 | 작음 |
| 큰 리전 | 다른 지역 클러스터 중 큰 곳 | 있음 | 중간 |
| 한국 프로덕션 | 한국 당근 서비스 클러스터 | 있음 | 가장 큼 |

- **리전** = AWS 데이터센터가 모인 지역. 리전 안에 AZ(데이터센터) 여러 개 **[배경]**
- **[글]** 당근은 여러 리전에 클러스터를 운영하고, 한국 프로덕션이 가장 큼
- 이 순서는 **피해 범위가 작은 곳부터** 바꾸는 점진적 배포. 리허설 → 작은 지점 → 큰 지점 → 본점
- 한계: 작은 클러스터에서 괜찮아도 큰 곳에서 괜찮다는 보장은 없음 (kube-proxy 글의 conntrack 문제가 그런 예)

### 3-3. 당근 앱 기능은 어디서 도나

- 앱 자체는 **휴대폰**에서 돌고, 클러스터에는 앱이 호출하는 **백엔드 서버**들이 Pod로 떠 있음

```
[휴대폰: 당근 앱] → 인터넷 → [NLB]
  → [Istio ingress gateway / ingress-nginx] ← 클러스터 정문 [글]
  → [게시글 API Pod] → [유저 API Pod] …
  → [클러스터 밖: DB(Aurora), 캐시(Redis), 파일 저장소]
```

- 기능 하나 = 여러 서비스 × 여러 Pod. 한 서비스 문제가 여러 서비스로 번짐 (글에서도 여러 서비스가 동시에 503)
- Pod는 **계산하는 쪽**, 데이터(기억하는 쪽)는 대부분 **클러스터 밖** 관리형 서비스 **[배경]**. 그래서 Pod가 수시로 죽고 떠도 괜찮음

---

## 4. Pod에서 Pod로 요청이 가는 흐름 **[배경]**

예시: 채팅 API Pod(노드 A) → `trade-api` Service 뒤의 Pod A, B, C (Pod C는 노드 B의 10.10.0.31)

### 4-1. 미리 준비해 두는 것

| 부품 | 어디에 | 미리 하는 일 |
|---|---|---|
| kube-proxy | 노드마다 1개 | 노드 커널에 "ClusterIP → Pod IP" 규칙 |
| Istio 리다이렉트 규칙 | **Pod 안** 네트워크 | "앱이 밖으로 보내는 TCP는 Envoy로" |
| istiod | 클러스터에 몇 대 | 각 Envoy에 설정과 주소록 전송 (xDS) |
| Envoy | Pod마다 1개 | istiod에서 인증서와 주소록을 받아 둠 |

⚠️ 커널 규칙이 **두 종류**: 노드 커널 규칙(kube-proxy가 씀)과 Pod 안 리다이렉트 규칙(Istio가 씀)

⚠️ Envoy가 istiod에 접속하는 것도 **kube-proxy 규칙**을 탐 (istiod Service 주소로 접속)

### 4-2. 요청 한 번의 길

```
[노드 A: 채팅 API Pod]                                  [노드 B: 거래 API Pod C]

 앱 ──(1) DNS 조회──▶ 노드 커널(kube-proxy 규칙) ──▶ CoreDNS
  │                     "trade-api = 172.20.0.10"
  │
  └─(2) 172.20.0.10:8080 ─▶ Pod 안 리다이렉트 ─▶ Envoy
                                                  │ (3) istiod가 준 주소록에서 C 선택
                                                  ▼
                              (4) 10.10.0.31:8080 ─────▶ Pod 안 리다이렉트 ─▶ Envoy ─▶ 앱
                                  노드 커널: 바꿀 것 없음        (5) mTLS 해제, 지표
                                  (kube-proxy 관여 X)
```

1. **DNS:** 앱이 kube-dns Service로 조회 → UDP라 Istio는 통과 → **kube-proxy 규칙**으로 CoreDNS 도착 → ClusterIP 응답. **[글]** 당근은 DNS 캡처를 쓰지 않음
2. **가로채기:** 앱이 ClusterIP로 TCP 연결 → Pod 안 규칙이 Envoy(15001번)로 돌림. 원래 목적지는 기억
3. **Pod 고르기:** Envoy가 LDS(8080은 HTTP) → RDS(Host가 trade-api, 재시도·타임아웃) → CDS(부하 분산, 연결 풀, mTLS) → <strong>EDS(주소록 [A, B, C])</strong>에서 C 선택
4. **전송:** Envoy가 **Pod IP로 직접** 연결. 노드 커널의 kube-proxy 규칙은 Service 주소에만 걸리므로 **할 일 없음**
5. **받기:** 받는 Pod의 리다이렉트 규칙 → Envoy(15006번) → mTLS 해제, 정책 검사, 지표 → 앱

| 단계 | kube-proxy + 노드 커널 | Istio 리다이렉트 | Envoy | istiod |
|---|---|---|---|---|
| 1. DNS | ✅ | 통과 (UDP) | – | – |
| 2. 가로채기 | – | ✅ | 받음 | – |
| 3. Pod 고르기 | – | – | ✅ | (미리 준 설정) |
| 4. 전송 | 통과 | Envoy 자신은 통과 | ✅ | – |
| 5. 받기 | – | ✅ | ✅ | – |
| Pod 변경 | ✅ 규칙 갱신 | – | 새 주소록 적용 | ✅ 새 주소록 전송 |

→ **kube-proxy는 바닥 길(DNS, Service 주소 변환), istiod와 Envoy는 서비스 호출 경로(어느 Pod로)**

### 4-3. Pod B가 내려갈 때

**바로잡은 점:** 처음에는 "내려가는 노드의 kube-proxy가 컨트롤 플레인에 알리고, 컨트롤 플레인이 다른 클러스터의 컨트롤 플레인에도 전달한다"고 이해했음. 실제로는:

| 이해했던 것 | 실제 |
|---|---|
| 모든 **클러스터**에 전달 | **같은 클러스터 안에서만**. 클러스터는 서로 독립이라 다른 클러스터는 그 Pod가 있는지도 모름 |
| 노드의 **kube-proxy**가 알림 | kube-proxy는 듣기만 함. **컨트롤 플레인이 먼저** 앎 (자기가 지우라고 했으니까) |
| 컨트롤 플레인이 **보내 줌** | kube-proxy와 istiod가 API 서버를 **구독(watch)** 해 두고 받음 |

```
① ReplicaSet 컨트롤러가 Pod B 삭제 요청 (Karpenter라면 축출 API) → API 서버가 B에 "삭제 중" 표시
② EndpointSlice 컨트롤러: B를 지우지 않고 ready=false, terminating=true로 표시
        │ 구독하던 쪽에 변경이 흘러감
        ├─▶ ③ 노드 B의 kubelet: Pod B 종료 절차 (preStop → 종료)
        ├─▶ ④ 모든 노드의 kube-proxy: 각자 자기 커널 규칙에서 B 제거
        └─▶ ⑤ istiod: Envoy들에게 "B 뺀 주소록" (EDS)
```

- kubelet = 노드에서 Pod를 실제로 띄우고 끄는 프로그램. Pod 상태 보고도 kubelet이 함
- **[배경] 누가 지우나:** Deployment 컨트롤러는 새 ReplicaSet을 만들고, 각 ReplicaSet이 유지할 Pod 수(replicas)를 바꾼다. 옛 ReplicaSet의 replicas가 줄면 ReplicaSet 컨트롤러가 그 수에 맞추려고 Pod를 실제로 지운다. Karpenter가 노드를 비울 때는 축출(Eviction) API를 써서 PDB(동시에 내려가도 되는 Pod 수 제한)를 지킨다
- **[배경] 목록에서 빠지는 방식:** EndpointSlice는 종료 중인 Pod를 바로 지우지 않고 표시만 바꾼다. kube-proxy와 istiod가 `ready=false`를 보고 트래픽 대상에서 뺀다. 단, 준비된 Pod가 하나도 없으면 kube-proxy는 종료 중이지만 아직 요청을 받을 수 있는(`serving=true`) Pod로 보내기도 한다
- ③과 ④⑤는 **서로 기다리지 않고 동시에** 진행 → **경주**. 주소록에서 빠지기 전에 Pod가 꺼지면 사고

---

## 5. kube-proxy 글과의 관계

→ 함께 읽은 글의 노트: [kube-proxy를 iptables에서 nftables로](/study/kube-proxy-nftables/)

### 5-1. 공통 뿌리, 다른 층

**Pod가 바뀌는데, 요청 보내는 쪽 주소록이 늦게 갱신된다**는 같은 문제를 서로 다른 부품에서 다룸.

| | kube-proxy 글 | Istio 글 |
|---|---|---|
| 주소록 전달자 | 노드마다 kube-proxy | istiod → 각 Pod의 Envoy |
| 주소록이 있는 곳 | 노드 리눅스 커널 | Envoy 메모리 |
| 증상 | **새 노드**의 Pod가 처음 몇 분간 통신 불가 | **내려가는 Pod**로 요청이 가서 503 |
| 느린 이유 | 도구 자체가 비효율 (iptables) | 불필요한 작업이 너무 많음 (full push) |
| 해결 | nftables로 전환 | 불필요한 full push 제거 |

비유: kube-proxy 글은 **새 지점이 전국 주소록을 손으로 옮겨 적느라** 몇 분간 배달을 못 한 것. Istio 글은 **본사가 순서만 바꾼 공문을 계속 보내느라** "이 집 이사 갔어요" 공문이 늦어진 것.

### 5-2. 당근도 Istio를 쓰고 있었다

**[글]** kube-proxy 글에도 Istio가 나옴: 실험 목표(Istio 호환성), Istio ingress gateway, `ca request failed` 로그 확인

Istio가 있어도 kube-proxy가 중요한 이유 (Envoy를 거치지 않는 통신)
1. **DNS 조회:** kube-dns Service로 가므로 kube-proxy 규칙을 탐. 새 노드에서는 Envoy까지 가 보지도 못하고 DNS에서 막힘
2. **Envoy가 주소록을 받으러 가는 길:** istiod Service 주소로 접속 → kube-proxy 규칙 필요. 닭과 달걀 관계
3. **[추정]** 사이드카가 없는 Pod의 통신

```
               ┌─ DNS 조회 ──────────────▶ kube-proxy 규칙  (kube-proxy 글)
앱의 요청 ─────┤
               └─ 서비스 호출 ─▶ Envoy ──▶ Envoy 주소록     (Istio 글)
                                  ↑
                     주소록 받으러 istiod 접속 ──▶ kube-proxy 규칙
```

→ 같은 클러스터의 <strong>아래층(바닥 길)과 위층(서비스 호출 경로)</strong>을 각각 고친 것

### 5-3. 노드 레벨 vs Pod 레벨?

**바로잡은 점:** "kube-proxy는 노드 레벨, Envoy는 Pod 레벨 문제"는 **증상 기준으로는 맞고, 원인 기준으로는 Istio 쪽이 어긋남.**

| | kube-proxy 글 | Istio 글 |
|---|---|---|
| 증상 단위 | 노드 하나 전체 (그 위 Pod 모두) | Pod(Envoy)마다 제각각. 같은 시각에도 일부 요청만 실패 |
| 원인 위치 | 각 노드의 kube-proxy | 중앙의 **istiod** |
| 원인 레벨 | 노드 레벨 | **클러스터(컨트롤 플레인) 레벨** |

> kube-proxy 문제는 원인도 증상도 노드 레벨이다. Envoy 쪽 문제는 증상은 Pod 단위로 나타났지만, 원인은 주소록을 나눠 주는 istiod(클러스터 레벨)에 있었다. Envoy는 피해자였다.

---

## 6. 글의 문제: 무엇이 503을 만들었나

```
원인 ① Sidecar 순서만 바꿔 저장 (5분마다 반복)   ─┐
원인 ② 스크랩용 headless Service Pod 교체          ─┴─▶ 쓸데없는 full push 폭증
                                                          ▼
                                          istiod 큐 적체 (평소에도 밀림)
                                                          ▼
                       배포·축출 때 "Pod B 빼라"(EDS)가 큐 뒤에서 대기
                                                          ▼
                       그사이 Pod B가 먼저 꺼짐 → Envoy가 꺼진 B를 고름 → 503
```

- full push와 가벼운 EDS가 **같은 큐**를 씀 → full push가 줄 서 있으면 EDS도 기다림

**[배경] 지표 읽을 때 주의:** `pilot_push_triggers`의 config가 20 늘었다고 설정이 20번 바뀐 게 아님. 설정 1번 변경으로 Envoy 20대에 작업이 생기면 20이 늘어남. 그래서 글은 변경 빈도를 `pilot_k8s_cfg_events`, `pilot_k8s_reg_events`로 따로 셈

---

## 7. Karpenter, EDS, full push

### 7-1. Karpenter: Pod가 내려가는 계기

**노드를 자동으로 늘리고 줄이는 도구** **[배경]**

- **늘리기:** 자리가 없어 대기하는 Pod를 보고 맞는 크기의 EC2를 바로 띄움
- **줄이기(consolidation):** 듬성듬성 빈 노드의 Pod를 다른 노드로 옮기고(축출) 빈 노드를 끔

비유: 손님 수에 맞춰 테이블을 늘리고, 한가하면 손님을 한쪽으로 모아 앉히고 빈 테이블을 치우는 매니저

| 글 | Karpenter가 한 일 | 그래서 |
|---|---|---|
| kube-proxy 글 | 늘리기가 빨라져 Overprovisioner를 없앰 | 새 노드에 Pod가 바로 올라가 첫 동기화 전에 통신 시도 |
| Istio 글 | 줄이기로 노드를 비움 | API Pod 축출 → 배포가 끝났는데도 503 |

→ **배포가 아니어도 Pod는 언제든 내려갈 수 있다**

### 7-2. EDS: 내려간 Pod를 빼는 수단

Envoy가 요청 하나를 처리할 때 보는 설정 순서

| 순서 | 이름 | 받는 설정 | 택배 비유 |
|---|---|---|---|
| ① | LDS (Listener) | 어떤 포트로 온 연결을 어떻게 처리할지 | 어느 창구로 온 주문을 받을지 |
| ② | RDS (Route) | HTTP 요청을 어느 cluster로 보낼지, **재시도·요청 타임아웃** | 주문서를 보고 어느 가게로, 안 되면 몇 번 다시 |
| ③ | CDS (Cluster) | 목적지 묶음의 방침 (부하 분산 방식, 연결 풀, 이상치 감지, mTLS, **연결** 타임아웃) | 그 가게의 배송 방침 |
| ④ | **EDS** (Endpoint) | 그 cluster의 **실제 Pod 주소 목록** | 그 가게 **지점 주소 목록** |

- **[배경] Istio 리소스와의 대응:** VirtualService(라우팅, 재시도, 타임아웃) → RDS, DestinationRule(부하 분산, 연결 풀, 이상치 감지, mTLS) → CDS. 타임아웃이 양쪽에 있지만 RDS는 요청 전체 시간, CDS는 연결을 맺는 시간이다
- Pod가 바뀌면 보통 **EDS만** 바뀜 (포트, 라우팅, 방침은 그대로)
- EDS만 보내는 **증분 갱신**은 가볍고 빨라야 정상. 이 글의 503은 **EDS가 늦게 도착**해서 생김

### 7-3. full push: EDS를 늦게 만든 원인

| | EDS 증분 갱신 (`full=false`) | full push (`full=true`) |
|---|---|---|
| 언제 | Pod 주소만 바뀜 | 서비스 공개 범위, 라우팅 규칙 등 **설정 자체**가 바뀜 |
| 정리본(PushContext) | 기존 것 사용 | **새로 만듦** |
| 큐에 넣는 Envoy | 연결된 **모든 Envoy** (보낼 게 있는지는 꺼낸 뒤 확인) | 연결된 **모든 Envoy** |
| 꺼낸 뒤 보내는 Envoy | 그 서비스를 구독한 Envoy만 | 바뀐 설정이 필요한 Envoy |
| 보내는 것 | EDS | 필요하면 LDS, RDS, CDS, EDS 무엇이든 |
| 비용 | 가벼움 | 무거움 |

비유
- EDS 증분: 그 가게 지점 주소록 **한 장만** 새로 인쇄해서 그 가게에 가는 기사에게만
- full push: 회사 전체 매뉴얼을 **새로 만들고** 기사 전원에게 **한 명씩** "바뀐 거 있나?" 확인

⚠️ **partial full push** **[글]**: full push여도 실제로 보내는 건 바뀐 일부일 수 있음 (로그는 여전히 `full=true`). full push가 무거운 이유는 **보내는 양이 아니라 보내기 전의 계산**

이 글에서 full push가 문제였던 이유
1. EDS와 **같은 큐**를 씀. **[배경]** 큐는 Envoy마다 한 칸이고, 이미 기다리는 칸이 있으면 새 요청을 그 칸에 합침. 그래서 full push를 기다리던 Envoy에 EDS가 오면 따로 앞질러 가지 못하고 그 full push와 함께 차례를 기다림 (6장의 "EDS가 큐 뒤에서 대기"가 일어나는 방식). 설정을 보내고 있는 중인 Envoy에 새 요청이 오면, 따로 모아 두었다가 그 전송이 끝난 뒤 큐 **맨 뒤**로 다시 넣음(Istio 1.28.2 `pushqueue.go`의 `MarkDone`). EDS가 이 시점에 도착하면 큐에 남은 다른 Envoy들을 모두 기다려야 할 수 있음
2. istiod 여러 대가 **각자** 함
3. **필요 없는** full push가 너무 많았음

---

## 8. 원인 ①: Sidecar와 Go map

### 8-1. 비유로 먼저

- **기사들(Envoy):** Pod마다 한 명씩, 아주 많음
- **본사(istiod):** 매뉴얼을 나눠 줌
- **연락처 명단(Sidecar):** 기사마다 "내가 배달 가는 가게 목록"
- **비서(사이드카 컨트롤러):** 5분마다 명단을 새로 써서 게시판에 붙임
- **주머니(Go map):** 비서가 명단을 만들 때 쓰는 도구. 이름표를 넣으면 중복은 합쳐 주지만 **꺼낼 때마다 순서가 뒤섞임**

```
5분 전 명단:  A, B, C
지금 명단:    C, A, B     ← 가게는 같고 순서만 다름
본사: "바뀌었다!" → 매뉴얼 전체 재작성 + 기사 전원 확인 (full push)
```

이게 5분마다 여러 장씩 → 본사 창구가 늘 바쁨 → 급한 "가게 B 문 닫음" 공지가 줄 뒤에서 대기 → 503

해결: 비서에게 ① 항상 **가나다순**으로 적고 ② 이전과 **같으면 다시 붙이지 않게** 함

### 8-2. Sidecar (Istio 리소스)

⚠️ "사이드카"가 두 뜻: Pod 옆 istio-proxy **컨테이너** vs Envoy 설정 범위를 정하는 **Sidecar 리소스**. 원인 ①은 **리소스** 쪽

**왜 필요한가 [배경]:** 기본 상태에서는 Envoy마다 메시 안 **모든 서비스** 설정을 받음 → 메모리 낭비, 어느 서비스가 바뀌든 모든 Envoy가 갱신 대상

**[글]** 생김새

```yaml
apiVersion: networking.istio.io/v1
kind: Sidecar
metadata:
  name: checkout
  namespace: shop
spec:
  workloadSelector:
    labels:
      app: checkout      # shop 네임스페이스의 checkout 앱에 적용
  egress:
  - hosts:
    - "./*"              # 내 네임스페이스(shop)의 서비스 전부
    - "shared/*"         # shared 네임스페이스에서 공개한 서비스 전부
```

- `egress.hosts` = 이 Envoy가 설정을 받을 서비스 목록. 형식은 `네임스페이스/서비스`

### 8-3. 목록은 "실제로 부른 기록"으로 정한다

**[글]** 당근의 사이드카 컨트롤러는 5분마다 Istio 통신 지표를 읽어, 각 워크로드가 실제로 부른 서비스를 egress.hosts에 더함

```
5분마다
  ① 통신 지표: "checkout이 지난 5분 동안 누구를 불렀나?" → payment, user, coupon
  ② 합치기: 기본 호스트(./*, shared/*) + 기존 호스트 + 새로 부른 호스트
  ③ checkout의 Sidecar에 저장
```

- **[추정]** 기존 호스트를 계속 합치므로 한 번 들어간 서비스는 빠지지 않고 쌓이는 방식으로 보임

### 8-4. 갱신 전에 목록에 없는 서비스를 부르면? **[배경 + 추정]**

글에 없는 내용. 일반적인 Istio 동작 기준.

```
0분  목록 = [./*, shared/*, payment, user, coupon]
2분  checkout이 처음으로 search 호출   ← 목록에 없음
5분  컨트롤러가 기록을 보고 search 추가 → 이후 Istio 설정대로 처리
```

| Istio 설정 | 2분 시점 결과 |
|---|---|
| `ALLOW_ANY` (기본값) | Envoy가 모르는 목적지는 **그냥 통과** → **kube-proxy 규칙**으로 Pod에 도착. 요청은 성공, Istio 기능(재시도 등)만 빠짐 |
| `REGISTRY_ONLY` | 모르는 목적지는 **막음** → 요청 실패 |

- **[추정]** "부른 기록"으로 목록을 채운다는 건 목록에 없는 호출도 일단 통과돼야 한다는 뜻 → 당근은 `ALLOW_ANY`일 가능성이 높음
- 공백을 줄이는 장치: `./*`, `shared/*`는 처음부터 있음. 공백은 **다른 네임스페이스 서비스를 처음 부를 때**만 생김
- "처음엔 넓게 열고, 실제 사용 기록으로 범위를 좁혀 가는" 운영. 그래서 **같으면 저장하지 않는** 조건이 꼭 필요했음

### 8-5. Go map

- **Go** = 구글이 만든 언어. 쿠버네티스, Istio, Prometheus가 대부분 Go
- **map** = 키로 값을 찾는 자료구조. 키가 중복될 수 없어서 **중복 제거**에 자주 씀
- **[배경]** Go는 map을 돌 때마다 **순서를 일부러 무작위로** 섞음 (순서에 기대는 코드를 막으려는 설계)

| 언어 | 꺼내는 순서 |
|---|---|
| **Go map** | **매번 무작위** |
| JavaScript `Map`, `Set` | 넣은 순서 그대로 |
| Python `dict` (3.7+) | 넣은 순서 그대로 |

**바로잡은 점:** Go map은 "목록을 저장해 둔 순서"가 아니라 **목록을 만드는 중에 잠깐 쓰는 도구**

```
① 재료: ./*, shared/*, payment, user, coupon, user(중복), search
② Go map에 넣기 (프로그램 메모리 안, 잠깐) → 중복 제거, 순서 없음
③ map에서 꺼내 배열로 → [coupon, ./*, search, user, shared/*, payment]  ← 꺼낼 때마다 다름
④ 배열을 Sidecar의 egress.hosts에 저장   ← 실제로 남는 것
```

| | Go map | Sidecar 목록 (egress.hosts) |
|---|---|---|
| 무엇 | 중복 제거용 임시 도구 | istiod가 읽는 저장된 설정 |
| 어디에 | 컨트롤러 메모리 | 쿠버네티스 |
| 순서 | 없음 | 있음 (배열) |

**문제 지점:** 순서가 없는 도구에서 꺼내 순서가 있는 배열에 그대로 담음 → istiod는 배열 순서까지 비교(**[글]**) → 변경으로 착각 → full push

**[배경]** 배열은 원래 순서가 의미 있는 자료형이라 `["a","b"]`와 `["b","a"]`는 다른 값. 쿠버네티스에서도 순서만 바꿔 저장하면 진짜 변경으로 기록되고, 지켜보던 istiod에 전달됨

**[배경]** 흔한 해결: `sort.Strings(hosts)`로 정렬한 뒤 기존과 같으면 저장하지 않기

---

## 9. 원인 ②: headless Service

### 9-1. headless Service란

**대표 주소(ClusterIP) 없이 Pod 주소 목록을 그대로 알려 주는 Service.** "머리(대표 주소)가 없는" Service

| | 일반 Service | headless Service |
|---|---|---|
| 비유 | 대표번호로 전화 → 상담원 중 한 명 연결 | 상담원 **직통번호 목록**을 알려 줌 |
| 설정 | `clusterIP` 자동 | `clusterIP: None` |
| DNS 응답 | 가상 IP 하나 | **Pod IP 여러 개** |
| Pod를 고르는 쪽 | kube-proxy 규칙 (또는 Envoy) | **부르는 쪽이 직접** |
| kube-proxy 규칙 | 있음 | 없음 **[배경]** |

언제 쓰나 **[배경]**: Pod 하나하나를 알아야 할 때
- DB, 메시지 큐 클러스터 (특정 Pod에 직접 붙어야 함)
- Pod끼리 서로 찾아 묶이는 프로그램
- **모니터링 수집** (이 글): Prometheus가 모든 Pod를 하나씩 찾아가 `/metrics`를 읽음

**[글]** 이 글의 headless Service는 Prometheus 스크랩용. Prometheus는 **메시 밖**에 있고 주소도 **쿠버네티스 EndpointSlice에서 직접** 찾음. 그런데 이 Service가 메시 안 Envoy 수천 개에 공개돼 있었음

### 9-2. 왜 full push까지 필요한가

**일반 Service는 왜 EDS만으로 되나:** 대표 주소가 고정이라 리스너("172.20.0.10:8080이면 trade-api")는 그대로. 주소 목록만 바꾸면 끝

**headless + TCP: Pod IP마다 리스너가 필요**
- TCP에는 Host 헤더가 없어서 Envoy가 **목적지 IP와 포트**로 어느 서비스인지 판단 (리스너, LDS)
- headless는 앱이 **Pod IP로 직접** 연결 → 리스너에 Pod IP가 하나하나 들어 있어야 함

```
EDS:  [A, B, C] → [A, C, D]          ← EDS로 갱신 가능
LDS:  B:8080은 있는데 D:8080은 없음  ← EDS로는 못 고침
```

- **[글]** Istio 1.28.2는 EDS 갱신과 함께 `HeadlessEndpointUpdate`를 이유로 **full push**를 요청
- **[배경]** Istio의 가벼운 증분 경로는 기본적으로 EDS 전용. 리스너가 바뀌어야 하면 full push 경로
- 비유: 소포에 가게 이름표 없이 **건물 번호만** 있음. 새 건물이 생기면 건물 번호표도 다시 찍어야 하는데, 본사는 이걸 전체 매뉴얼 재작성으로만 처리

**headless + HTTP: 리스너는 괜찮지만 DNS 목록 때문에**
- HTTP는 **Host 헤더**가 있어서 IP를 몰라도 서비스를 구분 → 리스너는 그대로
- 대신 DNS 답(Pod IP 목록)이 바뀜. DNS 캡처를 켜면 istio-agent가 istiod한테 받은 <strong>이름 → IP 목록(NDS)</strong>으로 DNS에 답함
- **[글]** 1.28.2는 NDS를 증분 갱신하지 않음 → `DNSName`으로 표시하고 **full push**
- **당근은 DNS 캡처를 안 써서 NDS를 구독하지도 않는데도** full push는 생김. 구독 여부 확인이 **작업을 큐에서 꺼낸 뒤**라서, 보낼 게 없어도 무거운 계산과 큐 작업은 다 함

**당근의 경우**
- **[글]** 포트 이름 `metrics`, `appProtocol` 비어 있음 → HTTP 전용으로 분류 안 됨 → **TCP 경로**
- **[배경]** Istio는 포트 이름이 `http-`, `grpc-`로 시작하거나 `appProtocol`이 있어야 프로토콜을 확실히 앎
- 포트를 HTTP로 바꿔도 DNS 목록 때문에 full push는 여전 → **근본 해결은 Envoy에게서 숨기기**

| | 일반 Service | headless + TCP | headless + HTTP |
|---|---|---|---|
| 목적지 구분 기준 | 대표 IP (고정) | Pod IP 하나하나 | Host 헤더 |
| Pod 교체 시 바뀌는 것 | EDS | EDS + **LDS** | EDS + **NDS** |
| 1.28.2 갱신 방식 | EDS 증분 | **full push** | **full push** (NDS를 안 써도) |

---

## 10. 해결

### 10-1. 해결 ①: 순서만 바뀌면 저장하지 않기 **[글]**

- 컨트롤러 reconcile 로직 수정: 중복은 하나만, **순서만 다르면 저장하지 않음**
- 알파 클러스터에서 Sidecar로 시작한 full push가 크게 줄어드는 것을 먼저 확인

### 10-2. 해결 ②: 스크랩용 Service를 Envoy에게서 숨기기 **[글]**

```yaml
metadata:
  annotations:
    networking.istio.io/exportTo: "~"   # 어떤 Envoy에게도 공개하지 않음
```

- 적용 후 istiod는 엔드포인트 캐시만 갱신하고 **EDS도 full push도 요청하지 않음**
- Prometheus는 전처럼 쿠버네티스에서 직접 찾아 수집 (알파에서 수집 대상이 모두 정상인지 확인)
- 고르는 조건: **Prometheus 스크랩 전용** + **최근 30일 메시 트래픽 없음** (Pod끼리 서로 찾는 headless Service를 숨기면 통신이 끊기므로)

### 10-3. 적용과 결과 **[글]**

적용 순서: 컨트롤러 먼저 → 어노테이션 두 번에 나눠 (노드마다 도는 워크로드용 → 애플리케이션용). 단계마다 full push 로그로 확인

- full push, 큐 대기, 설정 전송 시간, istiod CPU가 모두 크게 줄었음 (전후 수치는 원문에 있음)
- 부하가 비슷한 구간끼리도 다시 비교해 "배포가 적었던 날" 의심을 지움
- 이후 같은 API를 여러 번 배포했지만 UF + URX 503은 다시 나오지 않음

### 10-4. 고르지 않은 방법

| 방법 | 왜 아니었나 |
|---|---|
| preStop 대기 늘리기 | 증상만 가림. 평소에도 밀리는 큐는 그대로 |
| istiod 대수 늘리기 | **[추정]** 쓸데없는 full push는 모든 istiod가 똑같이 계산해야 함 |
| 스크랩용 포트를 HTTP로 지정 | 1.28.2에서는 HTTP headless도 full push |

---

## 11. 배운 점

1. **Istio가 있어도 kube-proxy는 바닥 길로 남는다.** DNS와 istiod 접속은 kube-proxy 규칙을 탄다. 쿠버네티스 위에 Istio를 올리면 주소록이 두 겹이 된다.
2. **Pod 종료와 주소록 갱신은 서로 기다리지 않는 경주다.** 주소록이 늦으면 꺼진 Pod로 요청이 간다. 배포뿐 아니라 Karpenter 같은 노드 정리로도 Pod는 언제든 내려간다.
3. **증상이 나타나는 곳과 원인이 있는 곳은 다를 수 있다.** 503은 각 Envoy에서 보였지만 원인은 중앙 istiod의 큐였다.
4. **가벼운 일과 무거운 일이 같은 큐를 쓰면, 무거운 일이 가벼운 일을 막는다.** 그래서 무거운 일(full push)을 줄이는 게 해결이었다.
5. **자동화 도구는 "같으면 저장하지 않는다"가 필요하다.** 그렇지 않으면 아무것도 안 바뀌어도 변경을 계속 만들고, 그걸 지켜보는 쪽이 무거운 일을 한다. Go map처럼 순서가 없는 도구에서 순서 있는 결과를 만들 때 특히 조심한다.
6. **필요 없는 정보는 아예 공개하지 않는다.** Prometheus만 쓰는 주소를 수천 개의 Envoy에 공개할 이유가 없었다. 프로토콜을 바꾸는 것보다 `exportTo`로 숨기는 게 근본 해결이었다.
7. **증상을 가리지 말고 원인을 찾는다.** 글은 preStop을 늘리거나 istiod를 늘리는 대신, 평소에도 큐가 밀린다는 사실에서 출발해 쓸데없는 full push의 출처를 찾았다.
8. **지표 이름을 그대로 믿지 않는다.** `pilot_push_triggers`의 config 증가량은 설정 변경 횟수가 아니라 프록시별 작업 수였다. 글은 부하가 비슷한 구간끼리 비교해 "배포가 적었던 날" 의심도 지웠다.
