# Kế hoạch mua đề HSK trên Android và iPhone

## Phạm vi

Bản Android và iOS cài thử dùng cùng luồng mua ngay trong ứng dụng bằng payOS. Mỗi cấp HSK có một đề mẫu miễn phí. Học viên mua từng đề một lần và làm lại trên web hoặc điện thoại bằng cùng tài khoản. Backend quyết định đề mẫu, giá bằng VND và quyền làm bài. Khi phát hành trên cửa hàng, cần lựa chọn kênh thanh toán phù hợp với thị trường phát hành.

Tính năng dùng API và cấu hình đang chạy. Chỉ xem xét thay đổi backend khi API hiện tại thiếu dữ liệu hoặc thao tác cần thiết để hoàn thành yêu cầu.

## Các phần triển khai theo thứ tự

| Phần | Thay đổi | Điều kiện nghiệm thu |
| --- | --- | --- |
| 1. Danh mục và quyền | Đọc giá và quyền từ API, ghi nhãn trên thẻ đề. Kiểm tra chi tiết đề trước khi bán. | Đề mẫu và đề đã mua đi thẳng tới chọn thời gian. Đề khóa hiển thị giá. Đề trống, đề có kỹ năng chưa hỗ trợ hoặc dữ liệu quyền chưa xác định không tạo đơn. |
| 2. Thanh toán trong app | Mở xác nhận cho đúng đề, gọi checkout dưới phiên đăng nhập và hiển thị trang payOS trong WebView trên cả hai hệ điều hành. | Người dùng biết tên đề và số tiền trước khi xác nhận. Bấm lặp dùng chung đơn. Có cách tiếp tục qua trình duyệt khi ứng dụng ngân hàng yêu cầu. |
| 3. Xác nhận và khôi phục | Lưu mã đơn theo máy chủ, tài khoản và đề. Kiểm tra lại với backend khi trở về từ ngân hàng, khi mở lại danh sách hoặc khi bấm kiểm tra. | Đơn chờ có thể tiếp tục. Đơn hủy hoặc hết hạn cho phép thử lại. Đúng đề chuyển sang làm bài khi backend xác nhận quyền. Đổi tài khoản không kế thừa đơn hoặc đề đã tải của người khác. |
| 4. Kiểm thử | Kiểm thử dữ liệu quyền, điều hướng thanh toán, khôi phục đơn và lỗi mạng. Kiểm tra gói JavaScript cho Android và iOS. | Ghi riêng kết quả tự động và các bước cần thiết bị hoặc giao dịch thật. |

## Hợp đồng với backend

- `GET /api/v1/exams` và `GET /api/v1/exams/:id` cung cấp thông tin đề và `access` gồm `isFree`, `isPurchased`, `canAttempt`, `price` và `currency`.
- `POST /api/v1/exam-payments/exams/:examId/checkout` tạo hoặc trả về đơn hiện hành. Khi tài khoản đã có quyền, API có thể trả ngay `accessGranted: true`.
- `GET /api/v1/exam-payments/:paymentId` trả trạng thái đơn của học viên. Backend nhận webhook, đối chiếu số tiền với payOS và ghi quyền tại máy chủ. Trang quay lại chỉ báo cho app kiểm tra giao dịch.
- Đề mẫu là đề còn tồn tại có ID nhỏ nhất ở từng cấp. Giá đề trả phí lấy từ `EXAM_PRICE_VND`. Đơn đang chờ giữ số tiền tại thời điểm tạo. Nếu giá hoặc số tiền thay đổi, học viên xem lại trước khi tiếp tục.
- Chi tiết đề khóa trả số câu và nhãn `sections[].skill` của từng phần. App dựa vào nhãn này khi xác nhận mua và hỗ trợ nghe, đọc, viết. Với một phần có nhiều kỹ năng, nhãn hiện tại phản ánh câu đầu tiên. App kiểm tra từng câu khi tải nội dung để làm bài. API trả nội dung câu hỏi và đáp án theo quyền của tài khoản.

## Cấu hình bản cài

App dùng `API_URL` đã cấu hình trong dự án. Học viên cần đăng nhập và có kết nối mạng khi mua. App dùng `websiteUrl` trong `app.json` để nhận diện trang quay lại của đơn payOS. Khi trở lại app, học viên cũng có thể bấm **Kiểm tra lại** để truy vấn trạng thái từ API.

Trong bản cài thử, `examCheckout` trong `app.json` có giá trị `payos`. Đổi thành `disabled` rồi build lại để ẩn chức năng mua và tiếp tục cho phép học viên làm các đề đã có quyền. Với bản phân phối qua App Store hoặc Google Play, cần chọn phương thức bán nội dung số theo cửa hàng và thị trường. Nếu áp dụng cơ chế mặc định, phần phát hành qua cửa hàng cần thêm StoreKit hoặc Google Play Billing cùng bước xác thực giao dịch ở backend. [Apple App Review Guidelines, mục 3.1](https://developer.apple.com/app-store/review/guidelines/#in-app-purchase) · [Chính sách thanh toán trên Google Play](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en)

## Tiến độ triển khai

| Phần | Kết quả |
| --- | --- |
| Danh mục và quyền | Thẻ đề hiển thị miễn phí, đã mua, giá hoặc đơn đang chờ. Trước khi tạo đơn, app tải chi tiết trực tuyến và kiểm tra quyền, số câu, giá và kỹ năng. |
| Thanh toán | Màn hình xác nhận và trang payOS dùng chung cho Android và iPhone. Có nút mở chính đơn đó trong trình duyệt để tiếp tục sang ngân hàng. |
| Khôi phục | App lưu mã đơn theo máy chủ, tài khoản, cấp và đề. Mở lại cấp HSK sẽ tìm đơn đang chờ. Khi app trở lại foreground hoặc người học bấm kiểm tra, app hỏi lại backend. Sau khi backend trả quyền, thẻ đề chuyển sang **Đã mua · Làm bài**. |
| Kiểm thử | Bộ kiểm thử dịch vụ và giao diện bao gồm bấm mua lặp, đổi giá, quay lại từ payOS trước khi backend ghi quyền, khôi phục đơn sau khi đóng màn hình, hết hạn, hủy, ngoại tuyến và đổi tài khoản. |

Chạy hai tệp kiểm thử thanh toán từ thư mục `app_hsk` bằng lệnh sau.

```sh
yarn test --runInBand --runTestsByPath src/services/exams/purchases.test.ts src/screens/Education/Exams/Hsk/ExamPurchaseModal.test.tsx
```

Ngày 11/12/2026, API đang triển khai trả giá, quyền truy cập và nhãn hai phần của đề **HSK 1 · H11334** (ID 19), gồm 20 câu Nghe hiểu và 20 câu Đọc hiểu. App đọc được cả hai phần và cho mở màn hình mua với API hiện tại.

Hai bộ kiểm thử mua đề đạt 12/12 ca, gồm cả dữ liệu có cấu trúc như đề H11334 trên máy chủ. Đã tạo và kiểm tra gói APK Android và IPA iPhone từ commit `1c9e2da`. Khi chạy toàn bộ kiểm thử app, 4 ca ở `Example` và `Skeleton` vẫn lỗi. Kiểm tra TypeScript toàn app ghi nhận 14 lỗi trùng với lần chạy trước khi thêm tính năng. Phần thử với ngân hàng và kiểm tra quyền trên hai thiết bị bằng giao dịch thật còn chờ nghiệm thu.

## Nghiệm thu trên thiết bị

Trên mỗi hệ điều hành, dùng hai tài khoản học viên và một cấp HSK có đề mẫu cùng đề trả phí. Kiểm tra lần lượt việc làm đề miễn phí, mở đơn, chuyển sang ngân hàng, hủy, đóng hẳn app rồi mở lại và mất mạng trong lúc chờ. Với giao dịch được phép thanh toán, kiểm tra lại quyền trên web và thiết bị thứ hai, sau đó đổi tài khoản trên cùng thiết bị. Đối chiếu giao dịch trên trang doanh thu của quản trị viên.

## Bản sửa sau khi thử trên iPhone 12

Tiêu đề Thống kê nằm trong vùng an toàn của màn hình. Danh sách đề giữ lưới hai cột và bố cục thẻ gốc. Số đỏ trên nền là thứ tự hiển thị 01, 02, 03. Mỗi số nằm gọn trong viền thẻ và tiếp tục đếm khi tải thêm đề. Trong Cài đặt, nhãn có thể xuống dòng để công tắc nằm trong thẻ.

App theo dõi cùng mã đơn khi payOS chuyển hướng, mở cửa sổ mới hoặc khi người học quay lại từ app ngân hàng. Khi WebView đến trang thành công của đúng đơn, app tự về danh sách ngay và hiện **Đang xác nhận** nếu quyền làm đề chưa cập nhật. App tiếp tục hỏi API ở nền và đổi thẻ sang **Đã mua · Làm bài** khi quyền đã được xác nhận. Nếu mở lại thẻ trong lúc chờ, app cho xem trạng thái của đơn đang có.

Đã chạy 29 ca kiểm thử, gồm lưới hai cột, thứ tự liên tục khi tải thêm đề, công tắc Cài đặt, vùng an toàn, quay về từ trang thành công payOS khi API còn chờ, mất kết nối và khôi phục quyền làm đề. Cần kiểm tra bản cài mới trên máy thực và dùng giao dịch đã có để đối chiếu quyền của đúng tài khoản.
