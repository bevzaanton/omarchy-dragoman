import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "logic/Config.js" as Config
import "logic/Hotkeys.js" as Hotkeys
import "logic/Languages.js" as Languages
import "logic/Status.js" as Status

// Settings, drawn inside the same card as the translator. Every change is
// saved at once through `app`; hotkeys are applied with an explicit button
// because Hyprland has to reload and validate them.
Item {
  id: view

  required property var app
  readonly property var strings: app.strings
  readonly property var cfg: app.config

  property color foreground: Commons.Color.menu.text
  property color muted: Qt.darker(foreground, 1.5)

  function focusRecorder() { recorder.forceActiveFocus() }

  readonly property var languageOptions: Languages.ordered([cfg.mine, cfg.second]).map(function(c) {
    var l = Languages.get(c)
    return { value: c, label: l.native + (l.native !== l.name ? "  ·  " + l.name : "") }
  })

  readonly property var providerOptions: Config.PROVIDERS.map(function(id) {
    return { value: id, label: Status.providerName(id, "") }
  })

  // Receives the keys while a hotkey is being recorded. Hyprland's own binds
  // are suspended by a submap meanwhile, so Super combinations reach us.
  Item {
    id: recorder
    focus: false
    Keys.priority: Keys.BeforeItem
    Keys.onPressed: function(event) {
      event.accepted = true
      if (!app.recordingAction) return
      if (event.key === Qt.Key_Escape && event.modifiers === Qt.NoModifier) {
        app.cancelRecording()
        return
      }
      var combo = Hotkeys.fromQt(event.key, event.modifiers, event.nativeScanCode)
      if (combo) app.finishRecording(combo)
    }
  }

  ColumnLayout {
    anchors.fill: parent
    spacing: Style.spacing.md

    // ---- header ------------------------------------------------------------
    RowLayout {
      Layout.fillWidth: true
      spacing: Style.spacing.controlGap

      Button {
        iconText: Commons.I18n.rightToLeft ? "" : ""
        tooltipText: strings.t("settings.back")
        onClicked: app.showTranslator()
      }
      Text {
        Layout.fillWidth: true
        textFormat: Text.PlainText
        text: strings.t("settings.title")
        color: view.foreground
        font.family: Style.font.family
        font.pixelSize: Style.font.title
        font.bold: true
        elide: Text.ElideRight
      }
      Text {
        textFormat: Text.PlainText
        text: app.settingsMessage
        color: app.settingsMessageIsError ? Commons.Color.urgent : view.muted
        font.family: Style.font.family
        font.pixelSize: Style.font.caption
        elide: Text.ElideRight
        Layout.maximumWidth: view.width * 0.5
      }
      Button {
        iconText: ""
        tooltipText: strings.t("action.close")
        onClicked: app.dismiss()
      }
    }

    ScrollView {
      id: scroller
      Layout.fillWidth: true
      Layout.fillHeight: true
      clip: true
      contentWidth: availableWidth
      ScrollBar.horizontal.policy: ScrollBar.AlwaysOff

      ColumnLayout {
        width: scroller.availableWidth
        spacing: Style.spacing.lg

        // ---- languages -------------------------------------------------------
        PanelSectionHeader { Layout.fillWidth: true; foreground: Commons.Color.menu.text; text: strings.t("settings.languages") }

        RowLayout {
          Layout.fillWidth: true
          spacing: Style.spacing.xl
          SearchableDropdown {
            Layout.fillWidth: true
            label: strings.t("settings.mine")
            options: view.languageOptions
            value: cfg.mine
            onChanged: function(v) { app.updateConfig("mine", v) }
          }
          SearchableDropdown {
            Layout.fillWidth: true
            label: strings.t("settings.second")
            options: view.languageOptions
            value: cfg.second
            onChanged: function(v) { app.updateConfig("second", v) }
          }
        }
        Hint { text: strings.t("settings.pairHint") }

        NumberField {
          label: strings.t("settings.delay")
          from: 200; to: 3000; stepSize: 100
          value: cfg.debounceMs
          onModified: function(v) { app.updateConfig("debounceMs", v) }
        }

        // ---- services --------------------------------------------------------
        PanelSeparator { Layout.fillWidth: true; Layout.topMargin: Style.spacing.md; foreground: Commons.Color.menu.text }
        PanelSectionHeader { Layout.fillWidth: true; foreground: Commons.Color.menu.text; text: strings.t("settings.services") }

        Dropdown {
          label: strings.t("settings.defaultProvider")
          options: view.providerOptions
          value: cfg.provider
          onChanged: function(v) { app.updateConfig("provider", v) }
        }

        Toggle {
          Layout.fillWidth: true
          label: strings.t("settings.fallback")
          description: strings.t("settings.fallbackHint")
          checked: cfg.fallback.enabled
          onClicked: app.updateConfig("fallback.enabled", !cfg.fallback.enabled)
        }

        Label2 { text: strings.t("settings.order"); visible: cfg.fallback.enabled }
        Repeater {
          model: cfg.fallback.enabled ? cfg.fallback.order : []
          RowLayout {
            required property string modelData
            required property int index
            Layout.fillWidth: true
            spacing: Style.spacing.sm
            Text {
              Layout.fillWidth: true
              textFormat: Text.PlainText
              text: (index + 1) + ".  " + Status.providerName(modelData, "")
              color: view.foreground
              font.family: Style.font.family
              font.pixelSize: Style.font.body
            }
            Button {
              iconText: ""
              tooltipText: strings.t("settings.moveUp")
              enabled: index > 0
              onClicked: app.updateConfig("fallback.order", Config.moveProvider(cfg.fallback.order, modelData, -1))
            }
            Button {
              iconText: ""
              tooltipText: strings.t("settings.moveDown")
              enabled: index < cfg.fallback.order.length - 1
              onClicked: app.updateConfig("fallback.order", Config.moveProvider(cfg.fallback.order, modelData, 1))
            }
          }
        }

        Label2 { text: strings.t("settings.deeplKey") }
        TextField {
          Layout.fillWidth: true
          password: true
          text: app.keys.deepl
          placeholderText: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx:fx"
          onEditingFinished: if (text.trim() !== app.keys.deepl) app.saveDeeplKey(text)
        }
        Hint { text: strings.t("settings.deeplKeyHint") }

        Hint { text: strings.t("settings.googleHint") }

        Label2 { text: strings.t("settings.mozhi") }
        TextField {
          Layout.fillWidth: true
          text: cfg.mozhiInstances.join(", ")
          onEditingFinished: app.updateConfig("mozhiInstances", Config.parseInstances(text))
        }
        Hint { text: strings.t("settings.mozhiHint") }

        Label2 { text: strings.t("settings.llmBaseUrl") }
        TextField {
          id: llmBase
          Layout.fillWidth: true
          text: cfg.openai.baseUrl
          onEditingFinished: app.updateConfig("openai.baseUrl", text.trim())
        }
        RowLayout {
          Layout.fillWidth: true
          spacing: Style.spacing.xl
          ColumnLayout {
            Layout.fillWidth: true
            spacing: Style.spacing.labelGap
            Label2 { text: strings.t("settings.llmModel") }
            TextField {
              Layout.fillWidth: true
              text: cfg.openai.model
              placeholderText: "gpt-4o-mini, qwen3:8b, …"
              onEditingFinished: app.updateConfig("openai.model", text.trim())
            }
          }
          ColumnLayout {
            Layout.fillWidth: true
            spacing: Style.spacing.labelGap
            Label2 { text: strings.t("settings.llmKey") }
            TextField {
              Layout.fillWidth: true
              password: true
              text: app.llmKey
              onEditingFinished: if (text.trim() !== app.llmKey) app.saveLlmKey(text)
            }
          }
        }
        Hint { text: strings.t("settings.llmHint") }

        // ---- hotkeys ---------------------------------------------------------
        PanelSeparator { Layout.fillWidth: true; Layout.topMargin: Style.spacing.md; foreground: Commons.Color.menu.text }
        PanelSectionHeader { Layout.fillWidth: true; foreground: Commons.Color.menu.text; text: strings.t("settings.hotkeys") }

        RowLayout {
          Layout.fillWidth: true
          spacing: Style.spacing.controlGap
          Text {
            Layout.fillWidth: true
            textFormat: Text.PlainText
            wrapMode: Text.Wrap
            text: app.hyprConnected ? strings.t("hotkey.connected") : strings.t("hotkey.notConnected")
            color: app.hyprConnected ? view.muted : Commons.Color.urgent
            font.family: Style.font.family
            font.pixelSize: Style.font.caption
          }
          Button {
            visible: !app.hyprConnected
            bordered: true
            text: strings.t("hotkey.connect")
            tooltipText: strings.t("hotkey.connectHint")
            onClicked: app.connectHyprland()
          }
        }

        Repeater {
          model: ["selection", "ocr", "input", "settings"]
          ColumnLayout {
            id: hotkeyRow
            required property string modelData
            readonly property string combo: cfg.hotkeys[modelData] || ""
            readonly property bool recording: app.recordingAction === modelData
            readonly property var taken: app.hotkeyConflicts[modelData] || []
            readonly property bool duplicate: Hotkeys.duplicates(cfg.hotkeys).indexOf(modelData) >= 0
            Layout.fillWidth: true
            spacing: Style.spacing.xs

            RowLayout {
              Layout.fillWidth: true
              spacing: Style.spacing.controlGap
              Text {
                Layout.preferredWidth: view.width * 0.38
                textFormat: Text.PlainText
                text: strings.t("hotkey." + hotkeyRow.modelData)
                color: view.foreground
                font.family: Style.font.family
                font.pixelSize: Style.font.body
                elide: Text.ElideRight
              }
              Button {
                Layout.fillWidth: true
                bordered: true
                selected: hotkeyRow.recording
                text: hotkeyRow.recording ? strings.t("hotkey.record")
                  : (hotkeyRow.combo || strings.t("hotkey.none"))
                onClicked: hotkeyRow.recording ? app.cancelRecording() : app.startRecording(hotkeyRow.modelData)
              }
              Button {
                iconText: ""
                tooltipText: strings.t("hotkey.clear")
                enabled: hotkeyRow.combo !== "" && !hotkeyRow.recording
                onClicked: app.setHotkey(hotkeyRow.modelData, "")
              }
            }
            RowLayout {
              Layout.fillWidth: true
              visible: hotkeyRow.taken.length > 0 || hotkeyRow.duplicate
              spacing: Style.spacing.controlGap
              Text {
                Layout.fillWidth: true
                textFormat: Text.PlainText
                wrapMode: Text.Wrap
                text: hotkeyRow.duplicate ? strings.t("hotkey.duplicate")
                  : strings.t("hotkey.taken").arg(hotkeyRow.taken.map(function(c) { return c.description || c.dispatcher }).join(", "))
                color: cfg.hotkeyReplace[hotkeyRow.modelData] && !hotkeyRow.duplicate ? view.muted : Commons.Color.urgent
                font.family: Style.font.family
                font.pixelSize: Style.font.caption
              }
              ToggleSwitch {
                visible: !hotkeyRow.duplicate
                checked: !!cfg.hotkeyReplace[hotkeyRow.modelData]
                onToggled: app.updateConfig("hotkeyReplace." + hotkeyRow.modelData, !cfg.hotkeyReplace[hotkeyRow.modelData])
              }
              Text {
                visible: !hotkeyRow.duplicate
                textFormat: Text.PlainText
                text: strings.t("hotkey.replace")
                color: view.muted
                font.family: Style.font.family
                font.pixelSize: Style.font.caption
              }
            }
          }
        }

        Label2 { text: strings.t("hotkey.source") }
        ButtonGroup {
          options: [
            { value: "copy", label: strings.t("hotkey.sourceCopy") },
            { value: "primary", label: strings.t("hotkey.sourcePrimary") }
          ]
          value: cfg.selectionSource
          onChanged: function(v) { app.updateConfig("selectionSource", v) }
        }

        RowLayout {
          spacing: Style.spacing.controlGap
          Button {
            bordered: true
            text: strings.t("hotkey.apply")
            enabled: app.hyprConnected && !app.recordingAction && Hotkeys.duplicates(cfg.hotkeys).length === 0
            onClicked: app.applyHotkeys()
          }
          Button {
            text: strings.t("hotkey.reset")
            onClicked: app.resetHotkeys()
          }
        }

        // ---- OCR -------------------------------------------------------------
        PanelSeparator { Layout.fillWidth: true; Layout.topMargin: Style.spacing.md; foreground: Commons.Color.menu.text }
        PanelSectionHeader { Layout.fillWidth: true; foreground: Commons.Color.menu.text; text: strings.t("settings.ocr") }

        MultiSelect {
          Layout.fillWidth: true
          label: strings.t("settings.ocrLanguages")
          options: Languages.LIST.filter(function(l) { return app.installedTesseract.indexOf(l.tess) >= 0 })
            .map(function(l) { return { value: l.code, label: l.native } })
          values: cfg.ocr.languages
          onChanged: function(values) { app.updateConfig("ocr.languages", values) }
        }
        Hint { text: strings.t("settings.ocrLanguagesHint") }

        Toggle {
          Layout.fillWidth: true
          label: strings.t("settings.ocrFreeze")
          description: "hyprpicker -r -z"
          checked: cfg.ocr.freeze
          onClicked: app.updateConfig("ocr.freeze", !cfg.ocr.freeze)
        }

        // ---- other -----------------------------------------------------------
        PanelSeparator { Layout.fillWidth: true; Layout.topMargin: Style.spacing.md; foreground: Commons.Color.menu.text }
        PanelSectionHeader { Layout.fillWidth: true; foreground: Commons.Color.menu.text; text: strings.t("settings.other") }

        Toggle {
          Layout.fillWidth: true
          label: strings.t("settings.closeAfterCopy")
          checked: cfg.closeAfterCopy
          onClicked: app.updateConfig("closeAfterCopy", !cfg.closeAfterCopy)
        }

        Item { Layout.preferredHeight: Style.spacing.lg }
      }
    }
  }

  component Hint: Text {
    Layout.fillWidth: true
    textFormat: Text.PlainText
    wrapMode: Text.Wrap
    color: view.muted
    font.family: Style.font.family
    font.pixelSize: Style.font.caption
  }

  component Label2: Text {
    Layout.fillWidth: true
    textFormat: Text.PlainText
    color: view.foreground
    font.family: Style.font.family
    font.pixelSize: Style.font.caption
  }
}
