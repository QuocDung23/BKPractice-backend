# Checklist rollout — Nộp lại không giới hạn (Submission)

Checklist này đi kèm thay đổi trên `fix/submission-unlimited-retries`
([PR #58](https://github.com/QuocDung23/BKPractice-backend/pull/58)), dựa trên `origin/main` 979e8ce.
Nó có **một migration Submission** và **một breaking change** ở API trạng thái bài nộp.

Script triển khai `/usr/local/sbin/bkpractice-deploy` nằm ngoài repository này; hành vi hiện tại của
nó không kiểm chứng được ở đây. Tài liệu này mô tả chuỗi bắt buộc, không khẳng định script đã được
cập nhật.

## Điều quan trọng nhất

[`continuous-deployment/spec.md`](../../../../specs/00-system/continuous-deployment/spec.md) ghi
trong mục Ngoài phạm vi: **"Tự chạy migration"**. Workflow chỉ pull image theo SHA, recreate service
và kiểm health. Vì vậy mỗi push vào `main` sẽ deploy code mới **trên schema cũ** cho tới khi
migration được chạy bằng tay.

Đã kiểm thật tình huống đó (code mới chạy trên schema cũ, PostgreSQL 17, ngày 2026-12-01):

| Hành vi                                | Code mới + schema cũ              | Sau khi chạy migration |
| -------------------------------------- | --------------------------------- | ---------------------- |
| Nộp bài                                | Đúng, 202                         | Đúng, 202              |
| Chặn khi đang chấm                     | Đúng, 409                         | Đúng, 409              |
| Nộp lại sau `ACCEPTED`                 | Đúng, 202                         | Đúng, 202              |
| Trạng thái `solved`                    | Đúng                              | Đúng                   |
| **Hai yêu cầu đồng thời cùng một bài** | **Sai: cả hai 202, 2 việc Judge** | Đúng, 202 + 409        |

Kết luận: bỏ migration thì hệ thống vẫn chạy và bản sửa chính vẫn có hiệu lực, nhưng **mất chốt
chống chạy đồng thời ở tầng lưu trữ** (SUB-002-FR-024). Khoảng giữa lúc deploy xong và lúc chạy
migration là khoảng rủi ro, nên hai bước phải làm sát nhau.

## Trước khi merge

- [ ] Đợi job `verify` của PR xanh. Pull request chỉ chạy `verify`; `publish` và `deploy` chỉ chạy
      khi push vào `main`, nên PR không deploy gì.
- [ ] Lưu ý về kiểm thử: khi chạy `pnpm test` toàn bộ trên máy đang tải nặng, vài suite của Identity
      có thể lỗi rồi tự hết. Hai lần chạy lỗi hai suite khác nhau, còn chạy riêng cả
      `identity-service` thì 39 suite và 245 kiểm thử đạt hết. Đây là flaky theo tải, không liên
      quan tới thay đổi này; CI trên runner riêng không có tải đó.
- [ ] Đếm dữ liệu production mà migration sẽ dọn. Câu này chỉ đọc, không sửa gì:

      SELECT count(*) FROM (
            SELECT row_number() OVER (
              PARTITION BY user_id, problem_id ORDER BY created_at DESC, id DESC
            ) AS rank
            FROM submissions
            WHERE kind = 'SUBMIT' AND problem_id IS NOT NULL
              AND status IN ('PENDING', 'QUEUED', 'RUNNING')
          ) t WHERE rank > 1;

          Khác 0 là số lượt nộp đang chờ sẽ bị đóng thành `INTERNAL_ERROR` khi migration chạy. Nếu con
          số lớn, nên chờ hàng đợi Judge rỗng rồi hãy rollout.

- [ ] Thống nhất với người làm frontend về breaking change ở mục dưới. Đây là thứ duy nhất trong đợt
      này có thể làm giao diện sai ngay sau deploy.
- [ ] Kiểm migration Learning `1700000016000-QuizDifficultyAndXpAwards` đã chạy trên production
      chưa. Nó vào `main` cùng PR #55 và #57, đã deploy ngày 2026-11-28 và 2026-11-30; vì deploy
      không tự chạy migration, nếu chưa ai chạy tay thì Learning có thể đang lỗi sẵn. Việc này độc
      lập với PR #58 nhưng cùng một hàng chờ migration.

## Breaking change với frontend

`GET /api/submissions/problems/:problemId/status` đổi hình dạng phản hồi:

```json
{ "state": "READY", "solved": true, "submissionId": "7b1f…" }
```

- `state` chỉ còn `READY` hoặc `JUDGING`; giá trị `SOLVED` **không còn**. Chỉ khoá nút nộp khi
  `state` là `JUDGING`.
- `solved` là cờ riêng cho huy hiệu đã giải, và **không bao giờ** chặn việc nộp.
- `submissionId` là mã công khai của lượt đang chờ phán quyết; nếu không có thì là lượt `ACCEPTED`;
  nếu cũng không có thì `null`.
- Mã lỗi `SUBMISSION_ALREADY_SUBMITTED` bị xoá. Chỉ còn `SUBMISSION_IN_PROGRESS` (409) khi còn một
  lượt đang chờ phán quyết.

Frontend cũ khoá nút theo `state !== 'READY'` sẽ tự chạy đúng ý muốn mới. Frontend cũ hiện huy hiệu
theo `state === 'SOLVED'` sẽ mất huy hiệu cho tới khi cập nhật.

## Cấu hình server bắt buộc

Thay đổi này **không thêm biến môi trường nào**. Các yêu cầu có sẵn vẫn giữ nguyên:

- `SUBMISSION_DATABASE_URL` phải tới được từ cả container migration và container runtime. Trong
  container, `localhost` không phải là container PostgreSQL.
- `COMMUNITY_GATEWAY_SECRET` đã là yêu cầu từ đợt 2026-11-28; thiếu nó thì Gateway và Community
  không khởi động được.
- `DOCKER_GID` phải khớp group của `/var/run/docker.sock` trên host, nếu không Judge báo
  `permission denied` khi tạo container sandbox. Trên Linux là group `docker`; trên Docker Desktop
  socket thuộc `root:root` nên giá trị là `0`.

## Chuỗi rollout

1. Lấy image `migration` và image app của **cùng một commit SHA**. Image `migration` chứa source và
   ts-node; image `runtime` chỉ chứa output đã biên dịch.
2. Merge PR vào `main`. Workflow publish image rồi chạy job `deploy`.
3. Đợi job `deploy` xanh; Compose health và Gateway `/health` đều phải đạt.
4. Ngay sau đó, dùng image `migration` với cấu hình và network sẵn có của server, chạy
   `pnpm migration:run:submission`. **Không** chạy lệnh này trong image runtime.
5. Xác nhận schema: cột `official_attempt` đã mất; tồn tại `UQ_submissions_open_attempt` (unique,
   partial theo `kind = 'SUBMIT'` và `status IN ('PENDING', 'QUEUED', 'RUNNING')`) và
   `IDX_submissions_owner_problem_submit`.
6. Khói nhanh trên một bài đã `PUBLISHED`, bằng một tài khoản thử:
   - `GET /api/submissions/problems/:problemId/status` trả `state` và `solved` tách biệt, không còn
     `SOLVED`.
   - Nộp một lời giải đúng, đợi `ACCEPTED`, rồi **nộp lại lần nữa** cho cùng bài: phải trả `202`.
   - Gửi hai yêu cầu nộp đồng thời cho cùng bài: phải có đúng một `202` và một `409`
     `SUBMISSION_IN_PROGRESS`.
   - Kiểm bảng `progress` ở Learning chỉ có một dòng cho cặp người học và bài đó, `solved_at` giữ
     lần giải đúng đầu tiên.

## Rollback

- `down` của migration dựng lại cột `official_attempt` và index cũ, nhưng **chỉ gần đúng**: nó chọn
  một dòng đại diện mỗi cặp người học và bài theo `DISTINCT ON`, ưu tiên `ACCEPTED`, không khôi phục
  nguyên trạng cờ cũ. Đã kiểm `up` → `down` → `up` tròn trịa trên dữ liệu thật.
- Bước dọn dữ liệu trong `up` **không hoàn nguyên được**: các lượt nộp đang mở trùng nhau đã bị đóng
  thành `INTERNAL_ERROR` sẽ không trở lại trạng thái chờ. Người học nộp lại được, nhưng bản ghi cũ
  vẫn mang `INTERNAL_ERROR` trong lịch sử.
- Chỉ hạ image mà không revert migration thì code cũ gặp schema mới: code cũ ghi `official_attempt`
  vào một cột không còn tồn tại và sẽ lỗi khi tạo bản ghi nộp bài. **Nếu rollback image thì phải
  revert migration**, theo thứ tự revert migration trước rồi mới hạ image, vì code cũ không chạy nổi
  trên schema mới.
- Nên có bản sao lưu database trước bước 4.

## Giới hạn đã biết

- **Chưa có hạn mức tần suất.** Một người học không bị giới hạn số lượt nộp mỗi phút; ràng buộc
  một-lượt-đang-chờ chỉ áp theo từng bài, nên nộp song song sang nhiều bài khác nhau vẫn đẩy được
  nhiều việc vào Judge. Việc này đã ghi ở mục "Để làm sau, không bỏ" trong
  [`tasks.md`](../../../../specs/03-submission/submit-code/tasks.md) và đang bị GW-009-FR-007 chặn,
  nên cần phê duyệt sửa spec GW-009 và tách thành PR riêng của api-gateway.
- **`submissionCount` ở báo cáo khoá học sẽ tăng.** `typeorm-submission-count.reader.ts` đếm mọi bản
  ghi `SUBMIT`, nên con số đổi nghĩa từ "số bài đã nộp" sang "số lượt nộp". Không phải lỗi, nhưng là
  thay đổi quan sát được ở UC04; chủ sở hữu cần chọn giữ nguyên hay đổi sang đếm số bài riêng biệt.
- **`.env.example` thiếu nhóm `R2_*`** mà `identity-service` bắt buộc, nên không dựng được Identity
  chỉ từ template. Lỗi có sẵn, không thuộc PR này, nhưng chặn việc dựng môi trường local đầy đủ.
