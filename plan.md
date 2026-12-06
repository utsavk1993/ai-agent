# Plan: Build a Production AI Agent From Scratch

A learning project. We build one chat agent, one small piece at a time, until it
has everything job postings mean by "built an AI agent and shipped it to
production": tool calling, an agent loop, tracing, evals, memory, RAG,
guardrails, and a real deployment.

---

## How we'll work

- **One lesson at a time.** Each lesson is small enough to finish in one
  sitting (1–2 hours). We don't start the next lesson until the current one
  works and you can explain it.
- **Concept first, then code.** For each lesson I explain the idea and why it
  exists, then we build it, then you test it in the UI.
- **Who writes what.** I write the boring scaffolding (config, Docker, CSS).
  You write the core pieces yourself with my guidance: the model call, the
  agent loop, the tools, the eval checks. Those are the parts interviews ask
  about.
- **No framework magic before you know what it hides.** We build the agent
  loop by hand first (Phase 2), and only later rebuild it in LangGraph
  (Phase 5). That way you know what LangGraph actually does for you.
- **Every lesson ends with:**
  - **Done when:** a check you can run yourself.
  - **You can now answer:** an interview question this lesson prepares you for.

---

## The models: Amazon Ergo and NVIDIA Nemotron

You mentioned "Argo". I'm assuming you meant **Ergo**, the open-weights model
Amazon released on 1 December 2026. Key facts for us:

- 1.1 trillion parameters (mixture of experts, 55B active per token). Tuned for
  coding and agentic work, so it's good at tool calling.
- Open weights, but the download is about 600 GB or more. **It cannot run on a
  laptop.** We'll call it through **Amazon Bedrock**, which offers an
  OpenAI-compatible Chat Completions endpoint.
- For day-to-day development we'll use **NVIDIA Nemotron** through NVIDIA's
  hosted API at build.nvidia.com. It's free (a trial tier with rate limits),
  OpenAI-compatible, and nothing gets downloaded to your laptop. It does need
  an internet connection: "development model", not "offline model".
- The code talks to a provider interface, so switching between Ergo and
  Nemotron is a one-line config change. Because both speak the OpenAI Chat
  Completions format, one client class covers both. This is also a common
  production pattern (dev/prod models, and fallback to a second vendor when
  the first one is down, in Lesson 10.3).
- Nemotron candidates: **Nemotron 3 Super** (120B, 12B active, a good
  balance of speed and quality) or **Nemotron 3 Ultra** (550B, 55B active,
  closer to Ergo in size). We pick one in Lesson 1.2 by testing which handles
  tool calls reliably.
- What runs where: Nemotron for everyday building and quick tests. Ergo for
  the eval runs that count, and in production.
- NVIDIA's trial terms apply to the free tier, so we send it made-up test data
  only, never anything personal.

To verify in Lesson 1.1: the exact Bedrock model/inference profile ID, the
region, and the per-token price. In Lesson 1.2: the Nemotron model ID, the
free-tier rate limits and whether tool calling works on the hosted endpoint. Secondary sources mention
`global.amazon.ergo-1.0`, but we'll confirm against the official model card.

---

## Tech stack (and why)

| Layer | Choice | Why |
|---|---|---|
| Backend | **Python + FastAPI** | Most agent job postings ask for Python. LangGraph, Langfuse, Ragas and most eval tooling are Python-first. |
| Frontend | **Next.js (React + TypeScript) + Tailwind** | Industry default. Easy streaming UI. |
| Database | **Postgres + pgvector** (Docker) | One database for chats, memory, LangGraph checkpoints and vectors. |
| Vector DB #2 | **Pinecone** (free tier) | Managed vector DB. We swap it in after pgvector, so you can compare the two. |
| Model | **Ergo on Bedrock** (main), **Nemotron on NVIDIA's API** (development) | See above. Both hosted, nothing downloaded. |
| Orchestration | Hand-written loop, then **LangGraph** | Learn the loop, then the framework. |
| Tracing | **Langfuse** (self-hosted in Docker), compare with **LangSmith** | Langfuse is open source and free to self-host. LangSmith is the one many postings name. |
| Evals | pytest + **Langfuse datasets**, LLM-as-judge, **Ragas** for RAG | Covers deterministic, model-graded and retrieval evals. |
| Guardrails | Our own checks, **Presidio** (PII), **Bedrock Guardrails**, compare with **NeMo Guardrails / Llama Guard** | Learn what the libraries do before relying on them. |
| Tools protocol | **MCP** | The standard way agents connect to tools now. |
| Deploy | Docker, GitHub Actions, **AWS** (backend), **Vercel** (frontend) | Bedrock is on AWS anyway. |

---

## What the finished app looks like

```
┌──────────────┬───────────────────────────────────────┬──────────────────┐
│ Chats        │  Chat window                          │  Under the hood  │
│              │                                       │  (added Phase 2) │
│ + New chat   │  You: what's 18% of 2,340?            │                  │
│              │                                       │  step 1: model   │
│ > Trip ideas │  Agent: ▸ used tool: calculator       │   → tool call    │
│   RAG notes  │         18% of 2,340 is 421.20.       │  step 2: tool    │
│   Old chat   │                                       │   → 421.2        │
│              │                                       │  tokens: 812     │
│              │  ┌─────────────────────────────────┐  │  cost: $0.0004   │
│              │  │ Type a message…            Send │  │  trace ↗         │
└──────────────┴──┴─────────────────────────────────┴──┴──────────────────┘
```

Left: chat list. Middle: the conversation, streamed. Right (from Phase 2): the
agent's steps, tool calls, tokens and cost for the last answer, with a link to
the full trace. The right panel is optional but it's the best way to *see* the
agent think.

```
Browser (Next.js)
   │  HTTP + Server-Sent Events (streaming)
   ▼
FastAPI ──► Agent (loop → later LangGraph) ──► Model provider ──► Bedrock (Ergo) / NVIDIA API (Nemotron)
   │              │                    │
   │              ├──► Tools (calculator, web, RAG search, MCP servers)
   │              └──► Guardrails (input / output / tool permissions)
   ▼
Postgres + pgvector (chats, messages, memory, checkpoints, vectors)
   └─ every step traced to Langfuse
```

---

## Phase 0: The empty shell (no AI yet)

Goal: the app you described. Chat list on the left, chat window in the middle.
The "agent" just echoes, so you can focus on how a chat app is wired.

| # | Lesson | You build | Done when |
|---|---|---|---|
| 0.1 | Project setup | Monorepo (`backend/`, `frontend/`), `docker-compose.yml` with Postgres, `.env.example`, lint and test tooling | `docker compose up` starts Postgres, both apps start with one command each |
| 0.2 | The UI shell | Sidebar with chat list + "New chat", chat window, message input. Mock data only. | You can click between fake chats, and it works at mobile width |
| 0.3 | Backend + database | FastAPI endpoints: create/list/delete chats, list/post messages. Tables `chats` and `messages`. Reply is an echo. | Messages survive a page reload |
| 0.4 | Streaming | Echo reply streamed word by word over Server-Sent Events | You see the reply "type itself out" |

**You can now answer:** "How do you stream an LLM response to a browser, and why SSE over WebSockets?"

---

## Phase 1: Talk to a model

Goal: replace the echo with a real model. Still no tools: this is a chatbot,
not an agent yet.

| # | Lesson | You build | Done when |
|---|---|---|---|
| 1.1 | Anatomy of an LLM call | A raw HTTP call to Ergo on Bedrock: messages, roles, temperature, max tokens. Read the raw JSON response. | A script prints Ergo's reply and the token counts |
| 1.2 | Provider interface | `ModelProvider` class, one OpenAI-compatible client configured for Bedrock (Ergo) or NVIDIA (Nemotron). Get a free NVIDIA API key. Config picks one. | Same chat works with either model by changing `.env` |
| 1.3 | Real streaming | Stream model tokens through to the UI | Replies stream from Ergo |
| 1.4 | System prompt and context | A system prompt, sending chat history, counting tokens, trimming history to fit the context window, logging cost per message | Long chats don't crash. Each message shows its cost |

**You can now answer:** "What actually gets sent to the model on each turn? What happens when the conversation is longer than the context window?"

---

## Phase 2: The agent loop, by hand

Goal: turn the chatbot into an agent. This is the most important phase.

| # | Lesson | You build | Done when |
|---|---|---|---|
| 2.1 | Tool calling | One tool (`calculator`) described with a JSON schema. See the model ask for it. | The raw response contains a tool call |
| 2.2 | The loop | `while` loop: call model → run requested tools → send results back → repeat until it answers. Max-steps limit. | Agent answers a question that needs 2 tool calls |
| 2.3 | More tools | `get_current_time`, `web_search`, `fetch_url`. Pydantic models validate tool arguments. | Agent picks the right tool for different questions |
| 2.4 | When things go wrong | Tool errors fed back to the model, timeouts, retries with backoff, bad JSON from the model | A tool that throws doesn't crash the chat |
| 2.5 | Show the steps | "Under the hood" panel: each step, tool call, arguments, result | You can watch the agent reason step by step |

**You can now answer:** "Walk me through how an agent loop works. How do you stop it from looping forever?"

---

## Phase 3: Observability (tracing)

Goal: see everything the agent did, after the fact. You can't fix what you
can't see, and you can't run evals without traces.

| # | Lesson | You build | Done when |
|---|---|---|---|
| 3.1 | Traces and spans | Self-hosted Langfuse in Docker. Trace every request: model calls, tool calls, tokens, latency, cost. | Each chat message has a clickable trace |
| 3.2 | Debugging with traces | Find a bad answer in Langfuse and fix the cause | You fixed one real bug using only the trace |
| 3.3 | LangSmith comparison | Send the same traces to LangSmith for one session | You can say what each tool does better |
| 3.4 | User feedback | 👍/👎 on each answer, saved as a score on the trace | Feedback shows up in Langfuse |

**You can now answer:** "How do you debug an agent in production? What do you log and what must you never log?"

---

## Phase 4: Evals

Goal: know whether a change made the agent better or worse, with numbers
instead of vibes. We do this early on purpose, so every later phase is
measured.

| # | Lesson | You build | Done when |
|---|---|---|---|
| 4.1 | A golden dataset | 20–30 test questions with expected behaviour (answer, which tools should be called) | Dataset lives in the repo and in Langfuse |
| 4.2 | Deterministic checks | Exact checks: right tool called, valid JSON, answer contains a number, under N steps | `make eval` prints a pass rate |
| 4.3 | LLM-as-judge | A judge prompt that grades answers on a rubric. Check the judge against your own grades. | You know how often the judge agrees with you |
| 4.4 | Regression evals in CI | Evals run on every pull request and fail below a threshold | A bad prompt change fails CI |
| 4.5 | Unit tests vs evals | Unit tests mock the model (fast, 100% coverage). Evals hit the real model (slow, scored). | You can explain why you need both |

**You can now answer:** "How do you evaluate an agent? How do you know your LLM judge is right?"

---

## Phase 5: LangGraph

Goal: rebuild the Phase 2 loop in LangGraph and learn what the framework adds.

| # | Lesson | You build | Done when |
|---|---|---|---|
| 5.1 | Graph basics | State, nodes, edges. Rebuild the agent as a graph. | Evals pass at the same rate as the hand-written loop |
| 5.2 | Checkpoints | Postgres checkpointer: resume a conversation, replay, time travel | Restarting the server mid-chat loses nothing |
| 5.3 | Human in the loop | `interrupt` before a risky tool. UI shows Approve / Reject. | Agent pauses and waits for your click |
| 5.4 | Hand-written vs framework | Write up the trade-offs | You can defend either choice in an interview |

**You can now answer:** "Why would you use LangGraph instead of a simple loop? When wouldn't you?"

---

## Phase 6: Memory

| # | Lesson | You build | Done when |
|---|---|---|---|
| 6.1 | Short-term memory | Summarise old turns when the context gets full | A 100-message chat still works and remembers the start |
| 6.2 | Long-term memory | Agent saves facts about you ("prefers Python") and recalls them in new chats | A new chat knows something from an old one |
| 6.3 | Memory hygiene | See, edit and delete what it remembers | You can wipe a memory from the UI |

**You can now answer:** "What's the difference between short-term and long-term memory in an agent? What are the privacy risks?"

---

## Phase 7: RAG (retrieval)

Goal: the agent answers from your own documents, with citations.

| # | Lesson | You build | Done when |
|---|---|---|---|
| 7.1 | Embeddings | Turn text into vectors. Compare similarities by hand. | You can explain cosine similarity with an example |
| 7.2 | Ingestion | Upload PDFs/Markdown, split into chunks, embed, store in pgvector | Your docs are searchable |
| 7.3 | Agentic RAG | `search_docs` as a tool the agent decides to call. Answers cite sources. | Answers link to the chunk they came from |
| 7.4 | Better retrieval | Hybrid search (keyword + vector), reranking, chunk size experiments | Retrieval evals improve and you can show by how much |
| 7.5 | RAG evals | Ragas: retrieval recall, faithfulness, answer relevance | Scores show in your eval report |
| 7.6 | Pinecone | Swap pgvector for Pinecone behind the same interface | Same evals, both stores, compared on cost and latency |

**You can now answer:** "How do you debug a RAG system that gives wrong answers? pgvector or Pinecone, and why?"

---

## Phase 8: Guardrails and security

Goal: the agent can't be talked into doing damage, leaking data or running up
the bill.

| # | Lesson | You build | Done when |
|---|---|---|---|
| 8.1 | Threat model | List what can go wrong: prompt injection, data leaks, harmful output, tool abuse, cost attacks | A one-page threat model in the repo |
| 8.2 | Input guardrails | Length limits, topic checks, prompt-injection detection | Known attack prompts get blocked |
| 8.3 | Indirect injection | A web page or document with hidden instructions. Treat tool output as untrusted data. | Agent doesn't follow instructions hidden in a fetched page |
| 8.4 | PII | Presidio: find and mask emails, phone numbers etc. before they reach the model or the logs | Traces contain no raw PII |
| 8.5 | Output and tool guardrails | Validate outputs, tool allowlists per user, approval for risky tools (from 5.3) | A tool can't be called with arguments outside its rules |
| 8.6 | Off-the-shelf guardrails | Try Bedrock Guardrails and one open-source option (NeMo Guardrails or Llama Guard) | You know what each catches and misses |
| 8.7 | Red-team evals | Add 20+ attack prompts to the eval suite | CI fails if a guardrail regresses |

**You can now answer:** "How do you defend an agent against prompt injection? Why is it never fully solved?"

---

## Phase 9: MCP

| # | Lesson | You build | Done when |
|---|---|---|---|
| 9.1 | MCP server | Move your tools into an MCP server | Agent uses tools over MCP |
| 9.2 | MCP client | Connect an existing third-party MCP server | Agent gains a tool you didn't write |

**You can now answer:** "What problem does MCP solve? What are its security risks?"

---

## Phase 10: Ship it to production

| # | Lesson | You build | Done when |
|---|---|---|---|
| 10.1 | Auth | Login, chats belong to a user | Users can't see each other's chats |
| 10.2 | Cost controls | Rate limit per user (HTTP 429), max tokens per request, AWS budget alert and spend cap | A script spamming the API gets throttled |
| 10.3 | Reliability | Model fallback (Ergo → backup model), timeouts, caching | Killing the primary model doesn't break the chat |
| 10.4 | Containers and CI/CD | Dockerfiles, GitHub Actions: lint, tests, evals, build, deploy | A merge to `main` deploys |
| 10.5 | Deploy | Backend on AWS (App Runner or ECS), frontend on Vercel, managed Postgres, secrets in a secrets manager | A public URL works |
| 10.6 | Production monitoring | Dashboards for latency, errors, cost, eval scores over time. Alerts. | You get alerted when error rate spikes |

**You can now answer:** "You shipped an agent. How do you know it's still working well a month later?"

---

## Phase 11: Stretch topics (optional)

- **Multi-agent:** a supervisor agent that hands work to specialist agents in LangGraph.
- **Self-hosting Ergo:** what it would take with vLLM or SGLang (GPUs, cost per hour vs Bedrock). Discussion and maths, not a real deployment.
- **Prompt versioning and A/B tests:** manage prompts in Langfuse and compare two versions on live traffic.
- **Fine-tuning:** when it's worth it versus better prompts or RAG.

---

## Project rules

- When this goes on GitHub as `utsavk1993/ai-agent` (name to be decided), it
  follows your CHECKLIST.md: an issue before each phase, private noreply email,
  100% unit test coverage, Playwright E2E tests, CI with the coverage gate,
  security scans, MIT license.
- 100% coverage with an LLM in the loop is a lesson in itself: unit tests mock
  the model, evals test the real one (Lesson 4.5).
- No real personal data in fixtures, screenshots or traces.
- Keys stay server-side. Budget alerts are set before the first Bedrock call.

---

## Rough cost

| Item | Cost |
|---|---|
| Nemotron on NVIDIA's API | Free trial tier (rate-limited) |
| Langfuse (self-hosted) | Free |
| Postgres + pgvector (Docker) | Free |
| Pinecone, LangSmith | Free tiers are enough |
| Ergo on Bedrock | Pay per token. A few dollars for the whole course if we develop on Nemotron and use Ergo for evals and testing. We'll check the real price in Lesson 1.1. |
| Deployment (Phase 10) | Low, mostly AWS. We set a budget cap first. |

---

## Questions for you before we start

1. **What should the agent be about?** Tools, RAG and evals need a topic. My
   suggestion: **an AI-engineering study buddy** that answers from docs you
   add (LangGraph docs, papers, your notes), searches the web and remembers
   what you've learned. It's useful to you while you learn, and different from
   your existing `support-agent` and `rag-lab` projects. Alternatives: a
   job-hunt assistant (job postings + your resume), or a personal finance
   helper.
2. **Do you have an AWS account with Bedrock access?** If not, Lesson 1.1
   starts with setting that up (plus a budget alert).
3. **Python backend OK?** I recommend it for the job market. A full
   TypeScript stack (Vercel AI SDK + LangGraph.js) is possible but less common
   in agent job postings.
4. **Pace:** how many lessons a week do you want to aim for?
5. **The right-hand "Under the hood" panel:** keep it (my recommendation, it
   makes the agent's steps visible) or stick to two panels?
