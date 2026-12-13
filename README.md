# Accident AI Desktop 1.1

Модель включена: assets/model.ubj и features.json (экспорт оригинальной XGBoost). Исходные pickle также сохранены, но не используются приложением.

## Получение установщиков через GitHub
Создайте отдельный репозиторий, загрузите всё содержимое этой папки, включая скрытую .github. В Actions выберите Build installers → Run workflow. После успешной сборки скачайте три артефакта, распакуйте их и распространяйте DMG / EXE. Сборка требует доступных GitHub hosted runners. Установщики не подписаны: macOS Gatekeeper и Windows SmartScreen могут предупреждать или блокировать запуск. Для публичного выпуска необходимы подпись и нотарификация macOS, подпись Windows.

## Локальная сборка (на целевой ОС)
Python 3.12 и Node 22 нужны только разработчику.
python -m pip install -r requirements.txt
python smoke_test.py
python -m PyInstaller --noconfirm --clean --onedir --name predict --collect-all xgboost --distpath backend-dist predict.py
npm install --ignore-scripts=false
npm run dist:mac (macOS) или npm run dist:win (Windows)

Результат в dist. Модель не переобучена, вероятность не калибрована; оценка класса Severity >=3 при произошедшем ДТП, не вероятность ДТП или травм. Сохранены исходные константы часа и региональной статистики.
