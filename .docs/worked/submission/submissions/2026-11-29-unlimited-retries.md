# 2026-11-29 — Nộp lại không giới hạn và dọn lỗi Submission

- Author: Claude
- Scope: `apps/submission-service` (module `submissions`), spec/plan/tasks SUB-002, hướng dẫn frontend

## Spec and plan

- Spec: [`.docs/specs/03-submission/submit-code/spec.md`](../../../specs/03-submission/submit-code/spec.md) (SUB-002)
- Plan: [`.docs/specs/03-submission/submit-code/plan.md`](../../../specs/03-submission/submit-code/plan.md)
- Tasks: [`.docs/specs/03-submission/submit-code/tasks.md`](../../../specs/03-submission/submit-code/tasks.md)
- Spec status at start: Approved (v1.0). Được chủ sở hữu phê duyệt sửa lên v1.1 trong phiên này.

## Questions clarified

| Question                                                | Conclusion                                                                                                                                                                                                                                                                                                            | Source                                                                               |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| "Nộp một bài rồi nộp lần nữa vẫn được" là lỗi gì?       | Không phải lỗi lập trình. Bản chốt 2026-11-24 cố ý cho nộp lại sau phán quyết sai và khoá sau `ACCEPTED`. Không có lỗ nào cho phép nộp lại sau `ACCEPTED`.                                                                                                                                                            | Đọc `applySubmitVerdictOnce` và `getProblemSubmissionState`                          |
| Quy tắc nộp bài nào đúng với sản phẩm?                  | Nộp lại không giới hạn, kể cả sau khi đã giải đúng, theo thông lệ LeetCode, Codeforces, HackerRank, AtCoder, Codewars. Không platform luyện tập nào khoá bài sau Accepted; mô hình một-lần-nộp chỉ dùng cho bài thi có hạn chót.                                                                                      | Chủ sở hữu chốt 2026-11-29                                                           |
| Bỏ khoá thì XP có bị cộng trùng?                        | Không. Learning lưu `problem_progress` một dòng mỗi người học và bài, `apply-accepted-submission.use-case.ts` idempotent theo `eventId`, giữ `solvedAt` lần giải đầu và `bestScore` là max.                                                                                                                           | `apps/learning-service/src/modules/progress`                                         |
| Spec Approved có cho khoá một lượt chính thức?          | Không. `SUB-002-FR-022` nói mỗi lần nộp lại tạo bản ghi mới và v1 không có hạn mức; mục Tình huống biên còn cho nộp đồng thời; Ngoài phạm vi loại trừ "giới hạn số việc chờ theo người dùng". Quy tắc khoá chỉ nằm trong `plan.md` và `tasks.md`, là nguồn chân lý thấp hơn. Việc bỏ khoá đưa code trở lại đúng spec. | Working agreement, mục Sources of truth                                              |
| Giữ chặn khi đang chấm thì xử lý xung đột spec thế nào? | Giữ chặn và sửa spec: thêm `SUB-002-FR-024` nêu rõ đây là chốt chống chạy đồng thời chứ không phải hạn mức tần suất, sửa Tình huống biên, thêm `AC-021` và `AC-022`.                                                                                                                                                  | Chủ sở hữu chốt 2026-11-29                                                           |
| Hạn mức tần suất đặt ở đâu?                             | Hoãn sang nhánh riêng cho api-gateway theo quy ước làm một service một lúc. Phát hiện thêm: `GW-009-FR-007` của `.docs/specs/gateway/submission/submit-code/spec.md` hiện **cấm** tạo hạn mức riêng theo người dùng cho Submit, nên phải xin phê duyệt sửa GW-009 trước. Ghi vào tasks.md mục "Để làm sau, không bỏ". | `.docs/specs/gateway/submission/submit-code/spec.md`                                 |
| Chọn cột boolean hay partial index theo `status`?       | Partial index theo `status`. Cột boolean phải gán tay ở ba chỗ nên một code path bỏ sót là khoá người học vĩnh viễn — đúng lớp lỗi đã sinh ra hành vi cũ.                                                                                                                                                             | Phân tích `applySubmitVerdictOnce`, `markFailedToDispatch`, `expireStaleSubmissions` |

## What was done

**Quy tắc nộp bài.** Người học nay nộp lại một bài bao nhiêu lần cũng được, kể cả sau khi đã giải
đúng. Khoá duy nhất còn lại là tối đa một lượt đang chờ phán quyết trên mỗi cặp người học và bài
tập. Mã lỗi `SUBMISSION_ALREADY_SUBMITTED` bị xoá vì không còn đường nào tới được nó;
`SUBMISSION_IN_PROGRESS` giữ 409 và đổi thông báo cho nói rõ là chờ kết quả rồi nộp lại được.

**Cơ chế khoá.** Cột `official_attempt` và index `UQ_submissions_official_attempt` bị bỏ. Thay vào
đó migration `1792515608000-AllowUnlimitedSubmissionRetries.ts` tạo partial unique index
`UQ_submissions_open_attempt` trên `(user_id, problem_id)` với điều kiện
`kind = 'SUBMIT' AND status IN ('PENDING','QUEUED','RUNNING')`, cộng index không duy nhất
`IDX_submissions_owner_problem_submit` phục vụ endpoint trạng thái. Migration dọn trước các bản ghi
mở trùng mà quy tắc cũ cho phép tồn tại, giữ bản mới nhất và kết thúc các bản thừa ở
`INTERNAL_ERROR`, nên index duy nhất tạo được trên dữ liệu production đang có.

**Trạng thái trả về frontend.** `GET /api/submissions/problems/:problemId/status` đổi từ
`{ state: 'READY' | 'JUDGING' | 'SOLVED', submissionId }` sang
`{ state: 'READY' | 'JUDGING', solved: boolean, submissionId }`. Đây là breaking change: giá trị
`SOLVED` biến mất, frontend phải đọc `solved` để hiện huy hiệu đã giải và chỉ khoá nút khi `state`
là `JUDGING`. Đã mô tả trong `.docs/guides/frontend-api.md`, nơi trước đó chưa có endpoint này.

**Bốn lỗi khác được sửa cùng đợt.**

1. Truy vấn trạng thái cũ lấy một bản ghi theo thứ tự ưu tiên `ACCEPTED` trước. Khi cho nộp lại
   không giới hạn, một người học đã giải đúng rồi nộp tiếp có đồng thời một dòng `ACCEPTED` và một
   dòng đang mở, nên bản ghi `ACCEPTED` sẽ che lượt đang chấm. Đổi sang một truy vấn tổng hợp trả cả
   `solved` lẫn `judging` trong một lượt.
2. Watchdog bỏ sót bản ghi Run ở `RUNNING`: điều kiện cũ chỉ cho `RUNNING` khi `kind = 'SUBMIT'`,
   nên một Run mắc ở `RUNNING` chờ vĩnh viễn và chủ sở hữu không bao giờ nhận kết quả. Giờ cả hai
   loại dùng chung tập trạng thái mở.
3. Redis chết có thể làm tắc consumer kết quả Judge: adapter cũ chỉ gọi `connect()` khi trạng thái
   là `wait`, nên khi Redis chết sau lúc đã kết nối thì lệnh publish nằm trong offline queue của
   ioredis và consumer với `prefetch(1)` không xử lý được kết quả nào khác. Thêm timeout trong
   adapter, cộng `enableOfflineQueue: false` và `commandTimeout` khi tạo client.
4. Điểm phân số từ Judge bị làm tròn âm thầm vì cột `score` là `integer`: siết parser thành số
   nguyên, khớp dòng "không ghi dữ liệu rác" của bảng Tình huống lỗi trong spec.

Thêm nữa, quy tắc ẩn điểm của trang danh sách và trang chi tiết được gộp về một hàm
`readObservableResult` trong domain. Trước đó danh sách xét `isTerminal(status)` còn chi tiết xét sự
tồn tại của dòng `submission_results` — hai điều kiện hiện cho cùng kết quả nhưng là hai nguồn chân
lý cho cùng một quy tắc `SUB-003-FR-010`.

## Why these choices

- **Partial unique index theo `status` thay cho cột boolean.** Ô khoá tự nhả trong chính câu `UPDATE`
  ghi phán quyết, với mọi phán quyết kể cả `ACCEPTED`, và cũng tự nhả khi watchdog hết hạn hoặc khi
  phát job thất bại. Quy tắc cũ phải gán `official_attempt = false` ở ba chỗ riêng biệt; chỉ cần một
  chỗ bỏ sót là người học bị khoá bài vĩnh viễn và phải sửa cơ sở dữ liệu bằng tay. Index vẫn nằm ở
  tầng lưu trữ nên hai yêu cầu đồng thời chỉ một cái thắng, đúng `SUB-002-FR-024`.
- **`solved` tách khỏi `state`.** Đã giải đúng và đang chấm là hai trục độc lập; trộn vào một enum
  khiến frontend không thể phân biệt "đã giải nên hiện huy hiệu" với "bị khoá không nộp được". Giữ
  `SOLVED` trong `state` sẽ tiếp tục gợi ý sai rằng nó khoá.
- **Truy vấn tổng hợp thay vì `LIMIT 1`.** Dùng `bool_or` và `array_agg ... FILTER` để lấy cả hai dữ
  kiện trong một lượt đi cơ sở dữ liệu, thay vì hai truy vấn hoặc một truy vấn bỏ sót dữ kiện.
- **Timeout cho publish realtime.** Spec đã nói việc phát realtime là best-effort và bản ghi vẫn phải
  hoàn tất khi Redis không sẵn sàng (`SUB-002-FR-020`), nên bỏ cuộc nhanh là đúng yêu cầu, còn chờ
  vô hạn thì vi phạm.
- **Giữ nguyên `AlreadySubmittedError` thành `SubmissionInProgressError`.** Lớp lỗi cũ mang tham số
  `state` với hai giá trị; sau thay đổi chỉ còn một nguyên nhân nên tham số đó thành nhánh code
  không bao giờ chạy và không test được.

## How the feature works

1. Người học bấm nộp bài. Gateway xác minh phiên, loại header định danh do client gửi và đặt lại
   `x-auth-user-id` từ access token, rồi chuyển `POST /api/submissions` sang Submission.
2. `SubmissionsController.submit` lấy chủ sở hữu qua `@TrustedOwner()` và gọi `SubmitCodeUseCase`.
3. Use case đọc trạng thái bài qua `getProblemSubmissionState`. Nếu `state` là `JUDGING` thì ném
   `SubmissionInProgressError` ngay, chưa gọi Learning và chưa tạo bản ghi. Bài đã giải đúng
   (`solved: true`) **không** chặn.
4. Use case lấy gói dữ liệu judge từ Learning qua luồng nội bộ, rồi lưu bản ghi chính thức ở
   `PENDING`. Nếu một yêu cầu đồng thời đã chiếm ô khoá, `INSERT` vi phạm
   `UQ_submissions_open_attempt`, repository đổi lỗi `23505` thành `SubmissionInProgressError` và
   không có bản ghi nào được tạo.
5. Use case phát việc `judge.request`, rồi đánh dấu bản ghi `QUEUED`. Nếu phát việc thất bại, bản
   ghi kết thúc `INTERNAL_ERROR`; vì ô khoá đọc `status`, việc đó cũng nhả ô khoá luôn.
6. Người học nhận 202 với mã bản ghi và trạng thái đã vào hàng đợi, không kèm phán quyết.
7. Judge trả `judge.result`. `JudgeResultConsumer` phân tích rồi gọi
   `ApplySubmitJudgeResultUseCase`, use case này ghi phán quyết, dòng kết quả và dòng outbox trong
   một giao dịch. Chính câu `UPDATE` đó đưa bản ghi ra khỏi tập trạng thái mở, nên ô khoá được nhả
   nguyên tử cùng lúc với phán quyết, kể cả khi phán quyết là `ACCEPTED`.
8. Người học có thể nộp lại ngay. `GET /api/submissions/problems/:problemId/status` lúc này trả
   `state: 'READY'` cùng `solved: true`.
9. Đường thất bại mà spec yêu cầu: Judge không trả kết quả trong 10 phút thì watchdog chuyển bản ghi
   sang `INTERNAL_ERROR`, nhả ô khoá và phát thông báo realtime; Redis không sẵn sàng thì bản ghi
   vẫn hoàn tất và sự kiện tiến độ vẫn vào outbox, chỉ thiếu thông báo realtime.

## Configuration

Không thêm biến môi trường. Thay đổi cấu hình duy nhất nằm trong mã nguồn:
`apps/submission-service/src/modules/submissions/submissions.module.ts` tạo client Redis với
`enableOfflineQueue: false` và `commandTimeout: REALTIME_PUBLISH_TIMEOUT_MS` (2000 ms) bên cạnh
`lazyConnect: true` đã có.

## Verification

- Commands run and their results:
  - `pnpm lint` — sạch.
  - `pnpm typecheck` — sạch.
  - `pnpm build` — thành công.
  - `pnpm exec jest apps/submission-service test/uc02 --runInBand` với PostgreSQL 17 thật
    (container Compose, database `bkpractice_submission_test`, role kiểm thử riêng): 32 suite đạt,
    1 bỏ qua, 251 kiểm thử đạt.
  - `typeorm migration:revert` rồi `migration:run` trên cùng database, với dữ liệu mà UC02 vừa sinh
    ra: `down` dựng lại được cột `official_attempt` và index cũ, `up` dọn lại và tạo lại
    `UQ_submissions_open_attempt` cùng `IDX_submissions_owner_problem_submit`. Đã đối chiếu `\d
submissions` để xác nhận cột cũ đã mất và hai index mới có đúng điều kiện.
  - Suite đếm lượt nộp (`SUBMISSION_COUNT_TEST_DATABASE_URL`) — 1 kiểm thử đạt.
  - `AC-021` và `AC-022` được phủ bằng kiểm thử trên PostgreSQL thật, không phải bằng giả định tuần
    tự: hai `saveOfficialSubmission` chạy song song cho đúng một cái thắng, và nộp lại sau
    `ACCEPTED` thành công.
- Phát hiện khi chạy: hai kiểm thử phân trang trong
  `typeorm-submission.repository.integration.spec.ts` tạo 5 lượt nộp cùng đang mở cho cùng một bài
  qua `repository.save`, lách được cờ `official_attempt` của quy tắc cũ. Index mới đọc `status` nên
  trạng thái đó bị chặn đúng theo `SUB-002-FR-024`; fixture được sửa cho mỗi bản ghi một bài riêng.
  Đường sản xuất không bị ảnh hưởng vì mọi bản ghi `SUBMIT` đều đi qua `saveOfficialSubmission`,
  còn `repository.save` chỉ dùng cho Run.
- Not verified:
  - Chưa xác minh script deploy `/usr/local/sbin/bkpractice-deploy` trên VPS có áp migration
    Submission mới hay không; script không nằm trong repo.
  - Bước dọn dữ liệu trong migration chạy đúng trên dữ liệu kiểm thử, nhưng chưa chạy trên dữ liệu
    production thật, nên số bản ghi mở trùng ở production chưa biết.
  - Hai suite PostgreSQL cần timeout dài hơn mặc định 5 giây của Jest khi khởi tạo DataSource trên
    máy này (`--testTimeout=180000`). CI hiện chạy với mặc định và vẫn đạt, nhưng đây là nguy cơ
    flake trên máy chậm.
