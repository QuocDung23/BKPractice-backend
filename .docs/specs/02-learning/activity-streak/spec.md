# LRN-011 Streak và Heatmap hoạt động học

## Trạng thái

Approved

Phiên bản 1.0, chốt ngày 2026-12-03 theo chỉ đạo của chủ sở hữu sản phẩm. Heatmap dùng cửa sổ trượt
365 ngày gần nhất. Các quyết định timezone và lịch sử dữ liệu được ghi rõ trong đặc tả này.

Giá trị hợp lệ: Proposed | Approved | Implemented | Verified

## Mục tiêu

Cho web và mobile dùng cùng một API của Learning để đọc streak hiện tại và heatmap hoạt động, tổng
hợp từ Problem đã được chấm ACCEPTED và Quiz đã pass. Cùng một người dùng nhận cùng quy tắc ngày và
cùng kết quả trên hai client.

## Tác nhân

- Người dùng đã xác thực: xem hoạt động của chính mình.
- Web và mobile: gọi cùng endpoint qua API Gateway.
- API Gateway: xác thực access token và chuyển tiếp ngữ cảnh người dùng tin cậy.
- Submission Service: phát sự kiện submission.accepted theo contract hiện có.
- Learning Service: ghi nhận dữ liệu hoạt động và sở hữu phép tổng hợp streak/heatmap.

## Bối cảnh

LRN-006 sở hữu tiến độ cá nhân và dữ liệu lần đầu giải Problem, nhưng loại streak khỏi phạm vi của
đặc tả đó. LRN-009 sở hữu lượt Quiz và quy tắc pass từ 90%. LRN-011 bổ sung một API đọc hoạt động riêng,
không sửa yêu cầu hay endpoint của LRN-006 và LRN-009.

Hiện web tự tính streak và heatmap từ danh sách Problem đã giải theo timezone của trình duyệt.
Mobile chưa đọc streak từ backend; giá trị trên Home hiện là dữ liệu demo. Vì vậy hai client chưa có
nguồn kết quả chung.

Learning hiện lưu mỗi receipt submission với eventId, userId, problemId và received_at; chưa lưu
occurredAt của sự kiện. Quiz attempt lưu finished_at và passed. Migration Progress ban đầu chỉ chép
last_event_id của mỗi Problem hiện hữu vào receipt, nên không có đủ lịch sử để dựng lại chính xác mọi
submission thành công trước rollout.

## Yêu cầu chức năng

- **LRN-011-FR-001 — Một nguồn cho hai client:** Web và mobile MUST đọc streak và heatmap từ cùng một
  API do Learning sở hữu. API Gateway chỉ xác thực và chuyển tiếp request.
- **LRN-011-FR-002 — Problem activity:** Mỗi sự kiện submission.accepted hợp lệ MUST tạo một hoạt
  động Problem, được nhận diện duy nhất bằng eventId và có thời điểm occurredAt từ contract Submission.
  RUN, submission thất bại hoặc sự kiện bị gửi lại MUST NOT tạo thêm hoạt động.
- **LRN-011-FR-003 — Quiz activity:** Mỗi Quiz attempt có status FINISHED và passed=true MUST tạo một
  hoạt động Quiz tại finished_at. Mỗi attempt chỉ tính một lần. Điều kiện pass giữ nguyên theo LRN-009:
  tỷ lệ đúng từ 90% trở lên.
- **LRN-011-FR-004 — Streak theo lần hoàn thành đầu tiên:** Với mỗi cặp user + Problem, streak chỉ
  xét lần ACCEPTED sớm nhất. Với mỗi cặp user + Quiz, streak chỉ xét lần pass sớm nhất. Các submission
  hoặc lượt pass lặp lại không làm tăng số ngày streak.
- **LRN-011-FR-005 — Ngày streak:** Một ngày là ngày streak nếu có ít nhất một lần hoàn thành đầu
  tiên thuộc ngày đó. Các ngày streak liên tiếp tạo thành streak hiện tại. Nếu hôm nay chưa có hoạt
  động, hệ thống MUST tiếp tục đếm từ hôm qua nếu hôm qua là ngày streak; nếu ngày streak gần nhất
  trước hôm qua thì streak hiện tại bằng 0.
- **LRN-011-FR-006 — Heatmap đếm từng hoạt động:** Heatmap MUST cộng từng submission Problem ACCEPTED
  và từng Quiz attempt pass trong ngày. Submit lại cùng Problem thành công hoặc pass lại cùng Quiz ở
  một attempt khác vẫn tăng activityCount, nhưng không tạo thêm lần hoàn thành đầu tiên cho streak.
- **LRN-011-FR-007 — Ranh giới ngày:** Một hoạt động thuộc ngày địa phương chứa thời điểm của nó.
  Ranh giới ngày là khoảng từ 00:00 bao gồm đến 00:00 ngày kế tiếp không bao gồm; hoạt động đúng
  00:00 thuộc ngày mới. Timezone áp dụng thống nhất cho cả hai client.
- **LRN-011-FR-008 — Heatmap 365 ngày:** Heatmap MUST trả 365 ngày lịch liên tiếp, kết thúc vào ngày
  hiện tại theo timezone Asia/Ho_Chi_Minh. Ngày bắt đầu là 364 ngày lịch trước ngày hiện tại. Mỗi ngày
  trong cửa sổ MUST xuất hiện, kể cả ngày có activityCount bằng 0.
- **LRN-011-FR-009 — API cá nhân:** Learning MUST cung cấp GET /api/progress/me/activity, không nhận
  query hoặc body. User ID luôn lấy từ principal tin cậy; request MUST NOT chọn user khác qua route,
  query hay body.
- **LRN-011-FR-010 — Tính streak độc lập khoảng heatmap:** currentStreakDays MUST được tính từ toàn bộ
  lịch sử hoạt động có sẵn, không bị giới hạn bởi from/to của heatmap.
- **LRN-011-FR-011 — Chỉ đọc từ client:** API MUST NOT cho client tạo, sửa hoặc xoá activity, streak
  hay heatmap. Dữ liệu chỉ đến từ submission.accepted và các Quiz attempt đã lưu trong Learning.
- **LRN-011-FR-012 — Bảo toàn thời điểm Problem:** Learning MUST lưu thời điểm occurredAt cho mỗi
  submission.accepted mới để xếp hoạt động vào ngày đúng, đồng thời khử trùng lặp theo eventId.

## Quy tắc nghiệp vụ

1. Streak đếm ngày, không đếm số item. Nhiều lần hoàn thành đầu tiên trong cùng một ngày vẫn chỉ
   đóng góp một ngày streak.
2. Một Problem chỉ đóng góp một ngày streak: ngày của occurredAt sớm nhất trong các event ACCEPTED
   của cặp user + Problem.
3. Một Quiz chỉ đóng góp một ngày streak: ngày của finished_at sớm nhất trong các attempt FINISHED
   có passed=true của cặp user + Quiz.
4. Heatmap dùng event-level count: mỗi eventId Problem và mỗi Quiz attempt pass hợp lệ đóng góp một.
   Delivery lại cùng eventId không được tính lần nữa.
5. Tất cả phép đổi timestamp sang ngày lịch dùng timezone đã chọn cho tính năng; không phụ thuộc
   timezone trên browser, điện thoại hoặc máy chủ.
6. Ngày heatmap và streak không phụ thuộc ngày người dùng gọi API; các timestamp nguồn là mốc thời
   gian có timezone.

## Quy tắc phân quyền

- Mọi người dùng đã xác thực được xem hoạt động của chính mình, không cần mã quyền riêng.
- User ID luôn lấy từ x-auth-user-id do Gateway xác minh.
- Người dùng, kể cả ADMIN hoặc LECTURER, không được xem streak/heatmap của người khác qua endpoint
  này.
- Khách chưa xác thực không có quyền truy cập.

## Đầu vào

GET /api/progress/me/activity

- Không có query hoặc body. Server tự chọn cửa sổ 365 ngày kết thúc vào ngày hiện tại theo timezone
  Asia/Ho_Chi_Minh.
- Không nhận userId.

## Đầu ra

Response thành công gồm:

- from: ngày đầu cửa sổ 365 ngày, dạng YYYY-MM-DD.
- to: ngày hiện tại theo timezone Asia/Ho_Chi_Minh, dạng YYYY-MM-DD.
- timeZone: timezone áp dụng.
- currentStreakDays: streak hiện tại theo FR-005, tính trên toàn bộ lịch sử có sẵn.
- days: đúng 365 phần tử, một phần tử cho mỗi ngày từ from đến to, theo thứ tự tăng dần:
  - date: ngày YYYY-MM-DD.
  - activityCount: số submission Problem ACCEPTED cộng số Quiz attempt pass trong ngày.

Ví dụ rút gọn cho cửa sổ kết thúc ngày 2026-12-03. Response thực tế có đủ 365 phần tử trong days:

    {
      "from": "2025-12-04",
      "to": "2026-12-03",
      "timeZone": "Asia/Ho_Chi_Minh",
      "currentStreakDays": 2,
      "days": [
        { "date": "2026-12-03", "activityCount": 1 }
      ]
    }

## Tình huống lỗi

| Trường hợp                         | Hành vi quan sát được |
| ---------------------------------- | --------------------- |
| Thiếu hoặc sai xác thực            | 401                   |
| Request có query không được hỗ trợ | 400                   |
| Lỗi lưu trữ ngoài dự kiến khi đọc  | Lỗi chuẩn hoá hiện có |

LRN-011 không thêm cấu trúc lỗi mới.

## Tình huống biên

- Hoạt động xảy ra ngay trước 00:00 thuộc ngày cũ; hoạt động tại đúng 00:00 thuộc ngày mới.
- Một Problem có nhiều event ACCEPTED: tất cả event hợp lệ được tính trong heatmap; chỉ event sớm nhất
  đủ điều kiện xác định ngày streak.
- Một Quiz có nhiều attempt pass: mọi attempt pass được tính trong heatmap; chỉ lần pass sớm nhất đủ
  điều kiện xác định ngày streak.
- Quiz fail, attempt chưa FINISHED và submission không ACCEPTED không tạo hoạt động.
- Nếu người dùng không có ngày streak hôm nay hoặc hôm qua, currentStreakDays bằng 0.
- Ngày không có hoạt động vẫn có mặt trong days với activityCount bằng 0.
- Cửa sổ heatmap là rolling 365 ngày, không phải năm dương lịch và không thay đổi theo ngày 1/1.
- 365 ngày là phạm vi truy vấn/hiển thị; không xoá receipt cũ vì LRN-006 cần giữ idempotency.
- Receipt cũ có thể không phản ánh đủ mọi submission hoặc thời điểm occurredAt; dữ liệu lịch sử này
  không được xem là đầy đủ theo quyết định phiên bản 1.0 ở mục Câu hỏi mở.

## Yêu cầu bảo mật

- **LRN-011-SR-001 — Định danh tin cậy:** User ID MUST chỉ đến từ principal do Gateway xác minh.
- **LRN-011-SR-002 — Cách ly người dùng:** Người dùng MUST NOT đọc hoạt động của tài khoản khác.
- **LRN-011-SR-003 — Cách ly service:** Learning MUST chỉ đọc dữ liệu trong database Learning và
  contract sự kiện nội bộ; không truy cập trực tiếp database Submission hoặc Identity.
- **LRN-011-SR-004 — Không có đường ghi từ client:** Request HTTP MUST NOT thay đổi activity hoặc
  streak.
- **LRN-011-SR-005 — Log an toàn:** Log MUST NOT chứa token, cookie hay header Authorization.

## Tiêu chí nghiệm thu

- **LRN-011-AC-001:** Cho trước một người dùng đã xác thực, khi web hoặc mobile gọi cùng endpoint,
  thì nhận cùng timezone, currentStreakDays và heatmap 365 ngày.
- **LRN-011-AC-002:** Cho trước một submission.accepted hợp lệ, khi event được nhận, thì heatmap cộng
  một hoạt động vào ngày của occurredAt và eventId được khử trùng lặp khi message giao lại.
- **LRN-011-AC-003:** Cho trước nhiều submission ACCEPTED của cùng một Problem ở các ngày khác nhau,
  khi đọc streak và heatmap, thì mỗi event tăng activityCount của ngày tương ứng nhưng chỉ ngày của
  lần đầu tiên có thể giữ streak.
- **LRN-011-AC-004:** Cho trước một Quiz attempt FINISHED passed=true, khi đọc heatmap, thì ngày
  finished_at tăng một; attempt pass tiếp theo cũng tăng heatmap nhưng không thay ngày streak đầu tiên.
- **LRN-011-AC-005:** Cho trước Quiz fail, Quiz chưa kết thúc hoặc submission không ACCEPTED, khi đọc
  heatmap, thì các kết quả đó không làm tăng activityCount.
- **LRN-011-AC-006:** Cho trước thời điểm hoạt động ngay trước và đúng 00:00 Asia/Ho_Chi_Minh, khi
  đọc heatmap, thì hoạt động trước nửa đêm thuộc ngày cũ và hoạt động đúng nửa đêm thuộc ngày mới.
- **LRN-011-AC-007:** Cho trước hôm nay không có lần hoàn thành đầu tiên nhưng hôm qua có, khi đọc
  streak, thì hệ thống tiếp tục đếm từ hôm qua; nếu hoạt động gần nhất trước hôm qua thì trả 0.
- **LRN-011-AC-008:** Cho trước ngày hiện tại 2026-12-03 theo timezone tính năng, khi đọc heatmap,
  thì response có from=2025-12-04, to=2026-12-03 và đúng 365 phần tử theo thứ tự ngày, gồm cả ngày
  có count bằng 0.
- **LRN-011-AC-009:** Cho trước request có query, khi gọi API, thì nhận 400; response không cho phép
  caller thay đổi khoảng ngày hoặc user được đọc.
- **LRN-011-AC-010:** Cho trước request không xác thực, khi gọi endpoint, thì nhận 401.
- **LRN-011-AC-011:** Cho trước request thêm userId của người khác, khi gọi endpoint, thì request bị
  từ chối vì trường không được hỗ trợ hoặc chỉ đọc dữ liệu của principal hiện tại.
- **LRN-011-AC-012:** Cho trước bất kỳ request đọc nào, khi kiểm tra state, thì API không tạo, sửa,
  xoá activity hoặc phát domain event.

## Ngoài phạm vi

- Tính lượt Problem thất bại, Run Code, Quiz chưa kết thúc hoặc Quiz fail là hoạt động.
- Đếm attempt Problem thành công như một phần của streak sau lần giải đầu tiên.
- Longest streak, huy hiệu, XP, leaderboard, nhắc học hoặc realtime notification.
- Chọn timezone riêng trong hồ sơ người dùng.
- Chọn khoảng ngày khác 365 ngày hoặc yêu cầu heatmap theo năm dương lịch.
- Endpoint để client ghi, sửa hoặc xoá activity.
- Đọc trực tiếp database Submission hoặc tạo service mới chỉ để tổng hợp streak.
- Khôi phục toàn bộ lịch sử submission trước rollout từ database Submission.
- Thay đổi các API Progress/Course của LRN-006 hoặc chính sách pass của LRN-009.

## Phụ thuộc

- [Kiến trúc Learning Service](../../../architecture/learning-service.md)
- [Quy tắc phụ thuộc](../../../architecture/dependency-rules.md)
- [ADR 0002](../../../adr/0002-revised-service-internal-architectures.md)
- [LRN-006 Progress](../progress/spec.md): dữ liệu lần đầu giải Problem và event submission.accepted.
- [LRN-009 Quiz](../quizzes/spec.md): trạng thái attempt, finished_at và ngưỡng pass 90%.
- [Ranh giới service](../../00-system/service-boundaries.md)
- [Chiến lược giao tiếp](../../00-system/communication.md)

## Câu hỏi mở

Không còn. Các quyết định của phiên bản 1.0:

1. Heatmap luôn trả 365 ngày trượt, bao gồm ngày hiện tại; API không nhận from/to.
2. Ngày được tính theo timezone cố định Asia/Ho_Chi_Minh để web và mobile có cùng kết quả.
3. Problem activity cũ chỉ có thể lấy từ receipt sẵn có; không backfill bằng cách đọc database
   Submission. Lịch sử trước rollout có thể thiếu hoặc xếp ngày gần đúng. Kể từ rollout, Learning lưu
   occurredAt của mỗi event mới.
4. Dữ liệu receipt không bị xoá sau 365 ngày; cửa sổ 365 ngày chỉ giới hạn heatmap và truy vấn gần đây.

## Lịch sử sửa đổi

| Ngày       | Phiên bản | Tác giả/Người review         | Tóm tắt                                                                 |
| ---------- | --------- | ---------------------------- | ----------------------------------------------------------------------- |
| 2026-12-03 | 1.0       | Chủ sở hữu sản phẩm và Codex | Chốt cửa sổ rolling 365 ngày, contract API và quy tắc dữ liệu activity. |

> Spec mô tả CÁI GÌ. Chi tiết module, port, entity, migration và thứ tự thực hiện thuộc về plan.md.
