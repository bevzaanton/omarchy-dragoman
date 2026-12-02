import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// The translator card: a toolbar (target language, service, actions), the
// editable original, the read-only translation and a status line. All state
// lives in Dragoman.qml (`app`); this file only draws it and reports input.
BorderSurface {
  id: card

  required property var app
  readonly property var strings: app.strings

  property color foreground: Commons.Color.menu.text
  property color muted: Qt.darker(foreground, 1.5)

  color: Commons.Color.menu.background
  borderSpec: Border.surfaceSpec("menu", "border", Commons.Color.menu.border, Math.max(1, Style.space(2)))
  radius: Style.cornerRadius
  padding: Style.spacing.panelPadding

  function focusSource(selectAll) {
    if (app.view !== "translate") return
    source.forceActiveFocus()
    if (selectAll) source.selectAll()
    else source.cursorPosition = source.length
  }

  // Keys shared by every focusable child: Esc always closes, Ctrl+Enter
  // translates now, Ctrl+Shift+C copies the translation.
  function handleKey(event) {
    if (event.key === Qt.Key_Escape) {
      app.dismiss()
      event.accepted = true
    } else if ((event.key === Qt.Key_Return || event.key === Qt.Key_Enter) && (event.modifiers & Qt.ControlModifier)) {
      app.translateNow()
      event.accepted = true
    } else if (event.key === Qt.Key_C && (event.modifiers & Qt.ControlModifier) && (event.modifiers & Qt.ShiftModifier)) {
      app.copyResult()
      event.accepted = true
    }
  }

  Keys.onPressed: function(event) { card.handleKey(event) }

  // Swallow clicks so they do not reach the scrim behind the card.
  MouseArea { anchors.fill: parent; onClicked: {} }

  function focusRecorder() { settingsView.focusRecorder() }

  SettingsView {
    id: settingsView
    app: card.app
    visible: app.view === "settings"
    anchors.fill: parent
    anchors.topMargin: card.contentTopInset
    anchors.bottomMargin: card.contentBottomInset
    anchors.leftMargin: card.contentLeftInset
    anchors.rightMargin: card.contentRightInset
  }

  ColumnLayout {
    visible: app.view === "translate"
    anchors.fill: parent
    anchors.topMargin: card.contentTopInset
    anchors.bottomMargin: card.contentBottomInset
    anchors.leftMargin: card.contentLeftInset
    anchors.rightMargin: card.contentRightInset
    spacing: Style.spacing.md

    // ---- toolbar ---------------------------------------------------------
    RowLayout {
      Layout.fillWidth: true
      spacing: Style.spacing.controlGap

      Dropdown {
        id: targetPicker
        Layout.preferredWidth: Style.space(210)
        showLabel: false
        options: app.targetOptions
        value: app.target
        onChanged: function(v) { app.chooseTarget(v) }
        Keys.onPressed: function(event) { if (event.key === Qt.Key_Escape && !popupOpen) card.handleKey(event) }
      }

      Dropdown {
        id: providerPicker
        Layout.preferredWidth: Style.space(210)
        showLabel: false
        options: app.providerOptions
        value: app.provider
        onChanged: function(v) { app.chooseProvider(v) }
        Keys.onPressed: function(event) { if (event.key === Qt.Key_Escape && !popupOpen) card.handleKey(event) }
      }

      Item { Layout.fillWidth: true }

      Button {
        iconText: ""
        tooltipText: strings.t("action.ocr")
        onClicked: app.runMode("ocr")
      }
      Button {
        iconText: ""
        tooltipText: strings.t("action.settings")
        onClicked: app.runMode("settings")
      }
      Button {
        iconText: ""
        tooltipText: strings.t("action.close")
        onClicked: app.dismiss()
      }
    }

    // ---- original --------------------------------------------------------
    TextPane {
      Layout.fillWidth: true
      Layout.fillHeight: true
      Layout.preferredHeight: 2
      foreground: card.foreground

      TextArea {
        id: source
        textFormat: TextEdit.PlainText
        wrapMode: TextEdit.Wrap
        selectByMouse: true
        placeholderText: strings.t("card.sourcePlaceholder")
        placeholderTextColor: card.muted
        color: card.foreground
        selectionColor: Style.selectionFillFor(card.foreground, Commons.Color.accent)
        selectedTextColor: card.foreground
        font.family: Style.font.family
        font.pixelSize: Style.font.title
        background: null
        text: app.sourceText
        onTextChanged: if (text !== app.sourceText) app.editSource(text)
        Keys.onPressed: function(event) { card.handleKey(event) }
      }
    }

    // ---- translation -----------------------------------------------------
    TextPane {
      Layout.fillWidth: true
      Layout.fillHeight: true
      Layout.preferredHeight: 3
      foreground: card.foreground
      tinted: true

      TextArea {
        id: result
        readOnly: true
        textFormat: TextEdit.PlainText
        wrapMode: TextEdit.Wrap
        selectByMouse: true
        placeholderText: app.busy ? "" : strings.t("card.resultPlaceholder")
        placeholderTextColor: card.muted
        color: card.foreground
        opacity: app.busy ? 0.55 : 1
        selectionColor: Style.selectionFillFor(card.foreground, Commons.Color.accent)
        selectedTextColor: card.foreground
        font.family: Style.font.family
        font.pixelSize: Style.font.title
        background: null
        text: app.resultText
        Keys.onPressed: function(event) { card.handleKey(event) }
        Behavior on opacity { NumberAnimation { duration: Style.duration(120); easing.type: Easing.OutCubic } }
      }
    }

    // ---- status ----------------------------------------------------------
    RowLayout {
      Layout.fillWidth: true
      spacing: Style.spacing.controlGap

      Text {
        Layout.fillWidth: true
        textFormat: Text.PlainText
        elide: Text.ElideRight
        text: app.statusText
        color: app.statusIsError ? Commons.Color.urgent : card.muted
        font.family: Style.font.family
        font.pixelSize: Style.font.caption
      }

      Button {
        iconText: ""
        tooltipText: strings.t("action.copy")
        enabled: app.resultText !== ""
        onClicked: app.copyResult()
      }
    }
  }

  // A scrollable text area with the kit's control chrome.
  component TextPane: ScrollView {
    id: pane
    property color foreground
    property bool tinted: false
    clip: true
    padding: Style.spacing.controlPaddingY
    ScrollBar.horizontal.policy: ScrollBar.AlwaysOff
    background: BorderSurface {
      color: pane.tinted ? Style.normalFillFor(pane.foreground, Commons.Color.accent, Commons.Color.urgent) : "transparent"
      borderSpec: Border.controlSpec(pane.activeFocus || (pane.contentItem && pane.contentItem.activeFocus) ? "focus" : "normal", pane.foreground, Commons.Color.accent)
      radius: Style.cornerRadius
    }
  }
}
