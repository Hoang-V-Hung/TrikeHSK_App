# HSK Masta

HSK Masta là ứng dụng di động giúp người học tiếng Trung luyện từng kỹ năng, làm đề thi thử HSK và theo dõi tiến độ hằng ngày. Thư mục `app_hsk` chứa ứng dụng Android và iOS, được viết bằng TypeScript với React Native 0.84 và React 19.2.

**Ứng dụng dùng backend TriceHSK đã triển khai.** Cả bản chạy local lẫn bản build đều đọc `API_URL` đã cấu hình trong `app_hsk/.env` và gọi API qua Internet.

## Người học có thể làm gì?

| Mục trong ứng dụng | Chức năng |
| --- | --- |
| Trang chủ | Xem mục tiêu hằng ngày, chuỗi ngày học, bài đang học và bài được đề xuất. |
| Học tập | Luyện nghe, nói, đọc, viết theo cấp độ và chủ đề. Phần viết có thẻ ghi nhớ và luyện nét chữ Hán. Phần thi thử cho phép chọn HSK 1–6, làm bài có giới hạn thời gian và xem kết quả. |
| Trò chơi PK | Ghép cặp với người học khác để trả lời câu hỏi theo lượt và xem điểm của hai bên theo thời gian thực. |
| Thống kê | Xem thời gian học trong tuần và thời gian dành cho từng hoạt động. |
| Tài khoản | Cập nhật hồ sơ, cấp độ HSK và tùy chọn hiển thị. |

Khi mất mạng, người học có thể tiếp tục với nội dung đã lưu trên thiết bị. Ứng dụng đồng bộ các hoạt động đang chờ khi kết nối lại. Đăng nhập lần đầu và ghép trận PK cần kết nối đến backend.

Mỗi cấp HSK có một đề mẫu miễn phí. Bản cài thử Android và iPhone có luồng mua từng đề bằng payOS và theo dõi đơn khi quay lại ứng dụng. Xem cấu hình và cách kiểm thử trong [kế hoạch mua đề](docs/ke-hoach-mua-de-payos.md).

## 1. Chuẩn bị môi trường

| Thành phần | Cần chuẩn bị |
| --- | --- |
| Dùng chung | Node.js 22.18.0 và Yarn Classic 1.22.22 là bộ phiên bản dùng trong hướng dẫn này. Nếu máy chưa có Yarn, chạy `npm install --global yarn@1.22.22`. |
| Android | JDK 17 và Android Studio. Trong SDK Manager, cài Android SDK Platform 36, Build-Tools 35.0.0, Platform-Tools, NDK 27.1.12297006 và CMake. Đặt `JAVA_HOME` trỏ tới JDK, `ANDROID_HOME` trỏ tới Android SDK và thêm thư mục `platform-tools` của SDK vào `PATH`. |
| iOS | Máy Mac có Xcode 16.1 trở lên và iOS Simulator. Dự án đặt deployment target là iOS 15.1. `Gemfile.lock` dùng Ruby 3.2.2 và Bundler 4.0.6. |

Từ thư mục chứa `app_hsk`, cài các gói JavaScript theo `yarn.lock` như sau. Chạy các lệnh ở những bước tiếp theo từ thư mục `app_hsk`, trừ khi có chỉ dẫn khác.

```sh
cd app_hsk
yarn install --frozen-lockfile
```


## 2. Chạy app local để phát triển

### Android

1. Mở máy ảo trong **Android Studio → Device Manager**, hoặc cắm điện thoại đã bật **USB debugging** và chấp nhận kết nối. Chạy `adb devices` và kiểm tra thiết bị có trạng thái `device`.
2. Tại terminal thứ nhất, chạy Metro và giữ cửa sổ này mở.

   ```sh
   yarn start
   ```

3. Tại terminal thứ hai trong `app_hsk`, chạy lệnh sau để build, cài và mở ứng dụng.

   ```sh
   yarn android
   ```

   Nếu điện thoại kết nối USB báo không tải được JavaScript, chạy `yarn adb:reverse` rồi tải lại ứng dụng. Lệnh này nối thiết bị với Metro qua cổng `8081`.

### iOS

Trên macOS, cài các thư viện native bằng CocoaPods từ thư mục `app_hsk`.

```sh
bundle install
cd ios
bundle exec pod install
cd ..
```

Chạy `yarn start` ở một terminal và `yarn ios` ở terminal thứ hai để mở ứng dụng trên Simulator. Nếu chạy bằng Xcode, mở `ios/apphsk.xcworkspace`, chọn scheme `apphsk` và một Simulator rồi nhấn **Run**.

## 3. Build bản chạy độc lập

### Android — tạo APK để cài thử

Trên Windows, chạy từ thư mục `app_hsk` bằng PowerShell.

```powershell
cd android
.\gradlew.bat :app:assembleRelease
cd ..
```

Trên macOS hoặc Linux, dùng `./gradlew :app:assembleRelease` trong thư mục `android`. Gradle đóng gói sẵn JavaScript vào APK để ứng dụng chạy độc lập với Metro. Bản release hiện dùng khóa debug của dự án để cài thử nội bộ.

Gradle tạo tệp `android/app/build/outputs/apk/release/app-release.apk`. Từ `app_hsk`, dùng ADB để cài APK lên thiết bị đã kết nối.

```sh
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

### iOS — chạy bản Release trên Simulator

Sau khi cài CocoaPods theo mục iOS ở trên, chạy từ `app_hsk` trên máy Mac. Lệnh này build bản Release với JavaScript đóng gói sẵn và mở ứng dụng trên Simulator.

```sh
yarn ios --mode Release --no-packager
```

## 4. Kiểm tra lần chạy đầu

Trên bản cài mới, ứng dụng hiển thị màn hình **Đăng nhập / Đăng ký**. Dùng tài khoản học viên đã được duyệt để đăng nhập bằng email hoặc Google. Nếu vừa đăng ký, ứng dụng sẽ thông báo chờ quản trị viên duyệt. Hoàn thành khảo sát đầu vào, sau đó mở **Học tập** và chọn một cấp độ có dữ liệu trên backend để kiểm tra việc tải bài.

## Tra cứu mã nguồn

| Đường dẫn | Nội dung |
| --- | --- |
| [src/screens](src/screens) | Các màn hình và luồng học, thi thử, đấu PK, thống kê, tài khoản. |
| [src/navigation](src/navigation) | Điều hướng giữa các màn hình, thanh tab và xử lý liên kết mở ứng dụng. |
| [src/services](src/services) | Gọi REST API, kết nối Socket.IO cho PK, lưu phiên đăng nhập và đồng bộ ngoại tuyến. |
| [src/components](src/components) và [src/theme](src/theme) | Thành phần giao diện dùng chung, màu sắc, biểu tượng và hình ảnh. |
| [android](android) và [ios](ios) | Cấu hình build và mã native của từng nền tảng. |

Các lệnh kiểm tra trong [package.json](package.json) gồm `yarn test` để chạy Jest, `yarn lint:type-check` để kiểm tra TypeScript và `yarn lint` để chạy toàn bộ bước kiểm tra ESLint, Prettier và TypeScript.
