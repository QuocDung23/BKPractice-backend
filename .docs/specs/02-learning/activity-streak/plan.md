# LRN-011 Kế hoạch triển khai Streak và Heatmap

## Trạng thái

Accepted for implementation theo yêu cầu của chủ sở hữu sản phẩm. Kế hoạch bám đặc tả Approved
phiên bản 1.0; kiến trúc Progress và route Gateway đã được đối chiếu trước khi sửa mã.

## Đặc tả liên quan

- [LRN-011 Streak và Heatmap hoạt động học](./spec.md) — Approved, phiên bản 1.0, ngày 2026-12-03.
- [LRN-006 Progress](../progress/spec.md) — nguồn lần giải Problem và contract submission.accepted.
- [LRN-009 Quiz](../quizzes/spec.md) — nguồn attempt và định nghĩa pass.

Đặc tả là nguồn chân lý cho activity được tính, cửa sổ rolling 365 ngày, timezone, response và
phân quyền. Kế hoạch chỉ ánh xạ yêu cầu đó vào module và adapter hiện có.

## Service đích

Service: Learning

## Kiến trúc service bắt buộc

Kiến trúc: DDD + Hexagonal Architecture.

Luồng phụ thuộc giữ chiều presentation -> application -> domain; infrastructure cài out port. Không
tách service và không thêm mô hình DDD cho mỗi bảng.

## Ảnh hưởng tới mã nguồn hiện có

- Mở rộng module apps/learning-service/src/modules/progress, nơi đã sở hữu Progress và
  ProgressEventReceipt.
- Mở rộng receipt hiện có để lưu occurredAt của mỗi submission.accepted mới; giữ eventId làm khoá
  idempotency và ghi receipt cùng transaction với Progress.
- Đọc Quiz attempt từ database Learning qua out port riêng của Progress; không import entity hoặc
  repository ghi của module quizzes.
- Thêm một route vào MyProgressController và allowlist Learning của Gateway.
- Giữ nguyên contract submission.accepted, API Progress đang có, schema Submission và mọi API Quiz.

## Thay đổi ở tầng domain

- Thêm mô hình dữ liệu activity tối thiểu để biểu diễn ngày hoàn thành đầu tiên theo user + Problem,
  ngày pass đầu tiên theo user + Quiz, và từng event dùng cho heatmap.
- Thêm một calculator thuần domain để:
  - chuẩn hoá các event thành ngày theo Asia/Ho_Chi_Minh;
  - tạo 365 ngày liên tiếp, từ ngày hiện tại trừ 364 ngày đến hôm nay;
  - cộng mỗi event thành công vào activityCount của ngày tương ứng;
  - tính currentStreakDays từ các ngày hoàn thành đầu tiên, xét hôm nay hoặc hôm qua làm ngày cuối
    của chuỗi hiện tại.
- Không tạo aggregate riêng cho streak hay lưu tổng hợp daily; bất biến không yêu cầu state được
  lưu riêng.

## Tầng application / Use case

- Thêm inbound port GetMyActivity và một use case cho GET /api/progress/me/activity.
- Use case lấy userId từ principal tin cậy, chụp một mốc hiện tại cho toàn request, tính cửa sổ
  365 ngày theo timezone cố định, gọi ActivityReader và chuyển dữ liệu qua calculator.
- ActivityReader là out port của Progress, gom bốn projection cần thiết:
  1. ngày giải đầu tiên của mỗi Problem từ Progress;
  2. ngày pass đầu tiên của mỗi Quiz từ attempt FINISHED/pass;
  3. từng receipt Problem trong cửa sổ 365 ngày;
  4. từng Quiz attempt FINISHED/pass trong cửa sổ 365 ngày.
- Không thêm Clock port dùng chung; use case chụp Date một lần và calculator nhận mốc đó làm input,
  giúp test xác định kết quả.

## Lưu trữ

- Mở rộng ProgressEventReceipt để lưu occurredAt của event nguồn. Consumer truyền đúng occurredAt
  trong payload Submission; eventId vẫn duy nhất và receipt vẫn được ghi nguyên tử với progress.
- ActivityReader đọc progress, progress_event_receipts và quiz_attempts trong database Learning.
- Các Quiz attempt pass lặp lại là các heatmap event riêng; lần pass đầu tiên theo user + Quiz chỉ
  dùng để tính streak.
- Không xoá receipt cũ sau 365 ngày; LRN-006 cần receipt để bảo đảm idempotency khi message cũ được
  gửi lại. 365 ngày chỉ giới hạn heatmap và truy vấn event gần đây.
- Không lưu trước current streak, daily activity count hoặc snapshot; tính tại thời điểm đọc.

## Thay đổi cơ sở dữ liệu

- Thêm cột occurred_at vào progress_event_receipts.
- Backfill receipt đang có bằng received_at vì occurredAt lịch sử không được lưu.
- Thêm index theo user_id và occurred_at để giới hạn truy vấn heatmap theo principal và cửa sổ.
- Không thêm bảng cho daily rollup và không thêm quan hệ xuyên service.

## Migration

- Tạo migration mới, không sửa migration LRN-006 đã chạy.
- Migration thêm occurred_at, chép received_at vào các receipt cũ, đặt NOT NULL sau backfill và tạo
  index.
- Down migration bỏ index và cột mới; không xoá receipt hoặc progress.
- Kiểm chứng migration trên PostgreSQL test: dữ liệu receipt/eventId được giữ, backfill có giá trị,
  down/up không làm mất state.
- Các receipt nền do migration LRN-006 tạo chỉ đại diện last_event_id của mỗi Problem và có
  received_at từ updated_at; lịch sử trước đó vẫn không đầy đủ và không thể phục hồi từ Learning.

## API

- GET /api/progress/me/activity, không có query hoặc body.
- API Gateway chỉ chuyển tiếp route đã allowlist; web và mobile gọi cùng route.
- Phản hồi gồm from/to do server tính, timeZone, currentStreakDays và đúng 365 ngày trong days.
- from là ngày địa phương cách ngày hiện tại 364 ngày; to là ngày hiện tại theo Asia/Ho_Chi_Minh.
- Mỗi phần tử ngày có date và activityCount; ngày không có activity vẫn có count bằng 0.
- Không đổi các route Progress khác và không thêm endpoint ghi.

## DTO / Kiểm tra dữ liệu

- Response DTO mô tả from, to, timeZone, currentStreakDays và daily items.
- Dùng DTO query rỗng hiện có để request không nhận tham số; tham số lạ trả 400 theo ValidationPipe.
- Mapper chuyển Date sang biểu diễn API; route không nhận userId.
- Swagger mô tả response và các lỗi 400/401/500.

## Phân quyền

- Dùng TrustedPrincipalGuard, decorator principal và ProgressExceptionFilter hiện có.
- Mọi vai trò đã xác thực chỉ đọc hoạt động của chính mình; không thêm permission.
- Thiếu hoặc sai principal trả 401; không cho ADMIN hoặc LECTURER đọc user khác.

## Messaging / Sự kiện

- Không đổi exchange, routing key, queue hoặc payload submission.accepted.
- Consumer Progress hiện có lưu occurredAt cùng receipt trong transaction hiện hành.
- Duplicate eventId trả duplicate như LRN-006; không tăng heatmap.
- Lỗi lưu trữ được ném lại để cơ chế retry/DLQ hiện có xử lý.

## Realtime

N/A — LRN-011 chỉ cung cấp API đọc HTTP; realtime notification nằm ngoài phạm vi đặc tả.

## Adapter hạ tầng

- TypeORM receipt repository lưu occurredAt trong cùng transaction.
- ActivityReader TypeORM chỉ đọc database Learning; truy vấn Quiz attempt qua out port riêng của
  Progress, không import entity/repository của module quizzes.
- Không thêm cache, dependency hoặc service bên ngoài.

## Xử lý lỗi

- Lỗi xác thực được ánh xạ thành 401 bởi guard/filter hiện có.
- Query parameter không được hỗ trợ trả 400; GET không nhận body.
- Lỗi đọc hoặc lưu unexpected dùng lỗi chuẩn hoá hiện có; không trả partial heatmap.
- Lỗi khi consume accepted event tiếp tục retry/DLQ theo cấu hình hiện có.

## Bảo mật

- Mọi truy vấn lọc theo principal userId lấy từ Gateway.
- Không dùng userId từ request và không truy cập database Submission hoặc Identity.
- Log không chứa Authorization, cookie, token hoặc raw event payload; chỉ dùng định danh cần chẩn
  đoán theo quy tắc Progress hiện có.
- Event receipt được lưu trong database do Learning sở hữu.

## Chiến lược kiểm thử

- Domain unit: first completion theo item, event heatmap lặp, ngày trống, streak hôm nay/hôm qua,
  reset streak, ranh giới 00:00 Asia/Ho_Chi_Minh và đúng 365 ngày.
- Application unit: principal được dùng làm userId, một mốc hiện tại cho request, gọi ActivityReader
  và không trả response một phần khi reader lỗi.
- Adapter unit/integration: receipt lưu occurredAt, lọc theo user và cửa sổ, Quiz chỉ lấy
  FINISHED/pass, tính đủ từng attempt, không nhân đôi eventId.
- Migration integration: backfill received_at, giữ receipt cũ, index và down/up.
- Controller/API integration: 401, query lạ 400, user isolation, 365 day buckets, zero-day và
  response contract.
- Consumer integration: accepted ghi occurredAt và receipt cùng transaction; duplicate/retry giữ
  idempotency.
- Gateway test: route được forward tới Learning và prefix/path không hợp lệ bị chặn.

## Khả năng quan sát

- Tái sử dụng logging/error filter hiện tại; không log raw event payload hoặc thông tin xác thực.
- Không thêm metric hay alert mới trong v1.

## Thứ tự triển khai

1. Thêm migration receipt occurred_at, index và kiểm thử migration.
2. Cập nhật entity, repository và consumer để ghi occurredAt đúng và giữ idempotency.
3. Thêm ActivityReader port/adapter cho Problem và Quiz projections.
4. Thêm domain calculator và unit tests cho timezone, streak, heatmap, rolling window.
5. Thêm use case, inbound port, DTO, controller và wiring trong ProgressModule.
6. Thêm allowlist route và kiểm thử Gateway.
7. Chạy test tập trung Progress, quality gates theo Definition of Done, rồi đối chiếu từng FR/AC.
8. Cập nhật tasks.md, worked entry và CodeGraph sau khi source thay đổi.

## Rủi ro

| Rủi ro                                                                        | Giảm thiểu                                                                                            |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Lịch sử Problem cũ không đủ và received_at có thể lệch ngày so với occurredAt | Nêu rõ dữ liệu cũ không đầy đủ; event mới lưu occurredAt nguồn. Không tuyên bố có backfill chính xác. |
| Quên ghi occurredAt cùng receipt                                              | Consumer và repository dùng cùng transaction; integration test accepted/duplicate.                    |
| Ngày bị lệch giữa web và mobile                                               | Tính ngày ở backend theo Asia/Ho_Chi_Minh và trả timeZone trong response.                             |
| Xoá receipt cũ làm message replay mất idempotency                             | Không có TTL/xoá receipt; 365 ngày chỉ là cửa sổ heatmap.                                             |

## Ngoài phạm vi của kế hoạch

Mọi mục trong Ngoài phạm vi của LRN-011, đặc biệt: thay đổi contract Submission, đọc database
Submission, client integration, custom date range, lưu snapshot, longest streak hoặc purge receipt.

## Tuân thủ kiến trúc

Feature nằm trong module Progress của Learning. Controller gọi inbound use case; use case phụ thuộc
vào ActivityReader out port và domain calculator; TypeORM adapter cài port bên trong database
Learning. Quiz attempt được đọc bằng projection riêng của Progress, không import mô hình ghi của
module Quiz. Gateway chỉ xác thực/chuyển tiếp route, không tính nghiệp vụ. Không thay đổi contract
Submission hoặc truy cập database xuyên service.
