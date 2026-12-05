# 2026-12-05 — Rà soát activity migration

- Author: Codex
- Scope: cấu hình PostgreSQL test và hướng dẫn rollout LRN-011.

## Spec and plan

- Spec: LRN-011 activity-streak, Approved.
- Plan/tasks: LRN-011 activity-streak.
- Spec status at start: Approved.

## Questions clarified

| Question | Conclusion | Source |
| --- | --- | --- |
| Consumer cũ có thể chạy sau migration? | Không; tạm dừng consumer cũ để bảo toàn occurredAt của event mới. | LRN-011 FR-012 và schema receipt |
| Cần tối ưu truy vấn thêm? | Chưa có số liệu chứng minh cần thay đổi; giữ truy vấn hiện tại. | Review code |

## What was done

Đăng ký migration occurred_at vào danh sách migration của PostgreSQL integration test. Bổ sung thứ tự rollout để consumer cũ không ghi thiếu cột bắt buộc.

## Why these choices

Danh sách test tường minh cần phản ánh schema hiện tại. Dừng consumer cũ tránh thay thế occurredAt nguồn bằng thời gian nhận, giữ đúng FR-012.

## How the feature works

Test database chạy migration mới cùng các migration Learning khác. Khi rollout, dừng consumer cũ, chạy migration rồi khởi động phiên bản mới; consumer mới ghi timestamp nguồn.

## Configuration

No configuration change.

## Verification

- `pnpm typecheck`: pass.
- Test calculator và reader: 6 pass; migration integration bị skip vì thiếu test database.
- Not verified: migration trên PostgreSQL và hiệu năng với dữ liệu thực tế.

## Remaining

- Not done: chạy integration test PostgreSQL.
- Risks: không rollout xen kẽ consumer cũ và mới; lịch sử receipt cũ vẫn gần đúng.
