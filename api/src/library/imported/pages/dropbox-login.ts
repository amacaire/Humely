// Imported from library/imported/raw/dropbox-login.html (see imported/README.md). Rewrites: the two
// vendor images (wordmark logo, Google/Apple sign-in buttons screenshot) are re-hosted at
// /imported-templates/assets/ (was usecure.s3.eu-west-1.amazonaws.com / assets.eu.usecure.io), %usecure_event_trigger%
// -> {{link}}, the vendor's own u_/u- class and id prefixes -> hml_/hml- (and .container -> .hml-container), the
// usecure-event-trigger JS-hook class and the usecure_password field name dropped (no functional purpose, pure
// vendor fingerprint). The two external <link> stylesheets (Google Fonts + itsecuredesk.com, another awareness
// vendor's own font CDN) are dropped — sanitizeImportedTemplateHtml never allows <link> at all, consistent with
// every other imported template. Layout, CSS, copy, Dropbox's own footer class names (dwg-*): untouched.
export const html = `<html>

<head>
    <meta charset="utf-8">
    <meta http-equiv="x-ua-compatible" content="ie=edge">

    <meta name="description" content="">
    <meta name="viewport" content="width=device-width, initial-scale=1">

    <style type="text/css">
        .hml-row {
            display: flex;
            flex-wrap: nowrap;
            margin-left: 0;
            margin-right: 0;
        }

        .hml-row .hml-col {
            position: relative;
            width: 100%;
            padding-right: 0;
            padding-left: 0;
        }


        .hml-row .hml-col.hml-col-26p82 {
            flex: 0 0 26.82%;
            max-width: 26.82%;
        }


        .hml-row .hml-col.hml-col-35p49 {
            flex: 0 0 35.49%;
            max-width: 35.49%;
        }


        .hml-row .hml-col.hml-col-37p69 {
            flex: 0 0 37.69%;
            max-width: 37.69%;
        }


        .hml-row .hml-col.hml-col-50 {
            flex: 0 0 50%;
            max-width: 50%;
        }


        .hml-row .hml-col.hml-col-100 {
            flex: 0 0 100%;
            max-width: 100%;
        }



        @media (max-width: 480px) {
            .hml-container {
                max-width: 100% !important;
            }

            .hml-row:not(.no-stack) {
                flex-wrap: wrap;
            }

            .hml-row:not(.no-stack) .hml-col {
                flex: 0 0 100% !important;
                max-width: 100% !important;
            }
        }


        body,
        html {
            margin: 0;
            padding: 0
        }

        html {
            box-sizing: border-box
        }

        *,
        :after,
        :before {
            box-sizing: inherit
        }

        html {
            font-size: 14px;
            -ms-overflow-style: scrollbar;
            -webkit-tap-highlight-color: rgba(0, 0, 0, 0)
        }

        p {
            margin: 0
        }

        form .error-field {
            -webkit-animation-duration: 1s;
            animation-duration: 1s;
            -webkit-animation-fill-mode: both;
            animation-fill-mode: both;
            -webkit-animation-name: shake;
            animation-name: shake
        }

        form .error-field input,
        form .error-field textarea {
            border-color: #a94442 !important;
            color: #a94442 !important
        }

        form .field-error {
            font-size: 14px;
            font-weight: 700;
            padding: 5px 10px;
            position: absolute;
            right: 10px;
            top: -20px
        }

        form .field-error:after {
            border: solid #0000;
            border-color: #ebcccc #88b7d500 #88b7d500;
            border-width: 5px;
            content: " ";
            height: 0;
            left: 50%;
            margin-left: -5px;
            pointer-events: none;
            position: absolute;
            top: 100%;
            width: 0
        }

        form .spinner {
            margin: 0 auto;
            text-align: center;
            width: 70px
        }

        form .spinner>div {
            -webkit-animation: sk-bouncedelay 1.4s ease-in-out infinite both;
            animation: sk-bouncedelay 1.4s ease-in-out infinite both;
            background-color: #ffffff80;
            border-radius: 100%;
            display: inline-block;
            height: 12px;
            margin: 0 2px;
            width: 12px
        }

        form .spinner .bounce1 {
            -webkit-animation-delay: -.32s;
            animation-delay: -.32s
        }

        form .spinner .bounce2 {
            -webkit-animation-delay: -.16s;
            animation-delay: -.16s
        }

        @-webkit-keyframes sk-bouncedelay {

            0%,
            80%,
            to {
                -webkit-transform: scale(0)
            }

            40% {
                -webkit-transform: scale(1)
            }
        }

        @keyframes sk-bouncedelay {

            0%,
            80%,
            to {
                -webkit-transform: scale(0);
                transform: scale(0)
            }

            40% {
                -webkit-transform: scale(1);
                transform: scale(1)
            }
        }

        @-webkit-keyframes shake {

            0%,
            to {
                -webkit-transform: translateZ(0);
                transform: translateZ(0)
            }

            10%,
            30%,
            50%,
            70%,
            90% {
                -webkit-transform: translate3d(-10px, 0, 0);
                transform: translate3d(-10px, 0, 0)
            }

            20%,
            40%,
            60%,
            80% {
                -webkit-transform: translate3d(10px, 0, 0);
                transform: translate3d(10px, 0, 0)
            }
        }

        @keyframes shake {

            0%,
            to {
                -webkit-transform: translateZ(0);
                transform: translateZ(0)
            }

            10%,
            30%,
            50%,
            70%,
            90% {
                -webkit-transform: translate3d(-10px, 0, 0);
                transform: translate3d(-10px, 0, 0)
            }

            20%,
            40%,
            60%,
            80% {
                -webkit-transform: translate3d(10px, 0, 0);
                transform: translate3d(10px, 0, 0)
            }
        }

        .hml-container {
            --bs-gutter-x: 0px;
            --bs-gutter-y: 0;
            margin-left: auto;
            margin-right: auto;
            padding-left: calc(var(--bs-gutter-x)*.5);
            padding-right: calc(var(--bs-gutter-x)*.5);
            width: 100%
        }

        sub,
        sup {
            line-height: 0
        }

        a[onclick] {
            cursor: pointer
        }





        body {
            font-family: arial, helvetica, sans-serif;
            font-size: 1rem;
            line-height: 1.5;
            color: #000000;
            background-color: #e7e7e7;
        }

        #hml_body a {
            color: #0000ee;
            text-decoration: underline;
        }

        #hml_body a:hover {
            color: #0000ee;
            text-decoration: underline;
        }

        #hml_content_form_4 button:hover {
            color: #FFF !important;
            background-color: #3AAEE0 !important;
        }

        #hml_content_form_4 input::placeholder {
            color: #000;
            opacity: 0.5;
        }

        #hml_content_form_4 {

            input,
            textarea,
            select,
            .checkbox-label {
                text-align: left;
            }
        }

        #hml_content_form_4 {

            input::placeholder,
            textarea::placeholder {
                text-align: left;
            }
        }
    </style>


</head>

<body>

    <div id="hml_body" class="hml_body" style="min-height: 100vh; display: flex; flex-direction: column;">

        <div id="hml_row_2" class="hml_row" style="background-color: #ffffff; padding: 0px;">
            <div class="hml-container" style="max-width: 1450px;margin: 0 auto;">
                <div class="hml-row">

                    <div id="hml_column_4" class="hml-col hml-col-50 hml_column"
                        style="display:flex;border-top: 0px solid transparent;border-left: 0px solid transparent;border-right: 0px solid transparent;border-bottom: 0px solid transparent;">
                        <div style="width: 100%;padding:0px;">

                            <div id="hml_content_image_6" class="hml_content_image"
                                style="overflow-wrap: break-word;padding: 10px 10px 0px 0px;">

                                <div style="position:relative;line-height:0px;text-align:left">
                                    <a href="{{link}}" target="_blank">
                                        <img alt=""
                                            src="/imported-templates/assets/dropbox-wordmark.png"
                                            style="width: 21%;max-width: 150.15px;" title="">
                                    </a>
                                </div>

                            </div>

                        </div>
                    </div>

                    <div id="hml_column_10" class="hml-col hml-col-50 hml_column"
                        style="display:flex;border-top: 0px solid transparent;border-left: 0px solid transparent;border-right: 0px solid transparent;border-bottom: 0px solid transparent;">
                        <div style="width: 100%;padding:0px;">

                            <div id="hml_content_divider_14" class="hml_content_divider"
                                style="overflow-wrap: break-word;padding: 10px;">
                                <div style="text-align:center;line-height:0" aria-label="divider">
                                    <div
                                        style="border-top-width:0px;border-top-style:solid;border-top-color:#BBBBBB;width:100%;display:inline-block;line-height:0px;height:0px;vertical-align:middle">
                                    </div>
                                </div>
                            </div>

                        </div>
                    </div>

                </div>
            </div>
        </div>

        <div id="hml_row_5" class="hml_row" style="background-color: #ffffff; padding: 0px;">
            <div class="hml-container" style="max-width: 1450px;margin: 0 auto;">
                <div class="hml-row">

                    <div id="hml_column_12" class="hml-col hml-col-100 hml_column"
                        style="display:flex;border-top: 0px solid transparent;border-left: 0px solid transparent;border-right: 0px solid transparent;border-bottom: 0px solid transparent;">
                        <div style="width: 100%;padding:0px;">

                            <div id="hml_content_divider_1" class="hml_content_divider"
                                style="overflow-wrap: break-word;padding: 0px 0px 10px;">
                                <div style="text-align:center;line-height:0" aria-label="divider">
                                    <div
                                        style="border-top-width:1px;border-top-style:solid;border-top-color:#d0d4d9;width:100%;display:inline-block;line-height:1px;height:0px;vertical-align:middle">
                                    </div>
                                </div>
                            </div>

                        </div>
                    </div>

                </div>
            </div>
        </div>

        <div id="hml_row_7" class="hml_row" style="background-color: #ffffff; padding: 30px 0px 0px;">
            <div class="hml-container" style="max-width: 1450px;margin: 0 auto;">
                <div class="hml-row">

                    <div id="hml_column_14" class="hml-col hml-col-35p49 hml_column"
                        style="display:flex;border-top: 0px solid transparent;border-left: 0px solid transparent;border-right: 0px solid transparent;border-bottom: 0px solid transparent;">
                        <div style="width: 100%;padding:0px;">

                            <div id="hml_content_divider_6" class="hml_content_divider"
                                style="overflow-wrap: break-word;padding: 10px;">
                                <div style="text-align:center;line-height:0" aria-label="divider">
                                    <div
                                        style="border-top-width:0px;border-top-style:solid;border-top-color:#BBBBBB;width:100%;display:inline-block;line-height:0px;height:0px;vertical-align:middle">
                                    </div>
                                </div>
                            </div>

                        </div>
                    </div>

                    <div id="hml_column_15" class="hml-col hml-col-26p82 hml_column"
                        style="display:flex;border-top: 0px solid transparent;border-left: 0px solid transparent;border-right: 0px solid transparent;border-bottom: 0px solid transparent;">
                        <div style="width: 100%;padding:0px;">

                            <div id="hml_content_text_28" class="hml_content_text"
                                style="overflow-wrap: break-word;padding: 10px 10px 15px;">

                                <div
                                    style="font-family: 'Cabin',sans-serif; font-size: 18px; line-height: 140%; text-align: left; word-wrap: break-word;">
                                    <p style="line-height: 140%;"><span
                                            style="color: #1e1919; text-align: left; white-space: normal; background-color: #ffffff; float: none; display: inline; line-height: 30.8px;">Se
                                            connecter ou S'inscrire</span></p>
                                </div>

                            </div>

                            <div id="hml_content_image_7" class="hml_content_image"
                                style="overflow-wrap: break-word;padding: 0px 0px 15px;">

                                <div style="position:relative;line-height:0px;text-align:center">
                                    <a href="{{link}}" target="_blank">
                                        <img alt=""
                                            src="/imported-templates/assets/dropbox-oauth-buttons.png"
                                            style="width: 100%;max-width: 358px;" title="">
                                    </a>
                                </div>

                            </div>

                            <div id="hml_content_text_40" class="hml_content_text"
                                style="overflow-wrap: break-word;padding: 10px;">

                                <div
                                    style="font-size: 14px; line-height: 140%; text-align: center; word-wrap: break-word;">
                                    <p style="line-height: 140%;"><span
                                            style="color: #34495e; line-height: 19.6px;">ou</span></p>
                                </div>

                            </div>

                            <div id="hml_content_form_4" class="hml_content_form"
                                style="overflow-wrap: break-word;padding: 10px 0px;">
                                <div style="text-align:center">
                                    <form style="display:inline-block;width:100%;box-sizing:border-box" action=""
                                        method="GET" target="_self">
                                        <div>
                                            <div style="padding-bottom:10px">
                                                <div
                                                    style="text-align:left;color:#6e6c6c;font-size:13px;padding:0px 0px 3px">
                                                    <label>Courriel *</label></div>
                                                <div style="position:relative"><input type="email" required=""
                                                        placeholder=""
                                                        style="border-top-width:1px;border-top-style:solid;border-top-color:#CCC;border-left-width:1px;border-left-style:solid;border-left-color:#CCC;border-right-width:1px;border-right-style:solid;border-right-color:#CCC;border-bottom-width:1px;border-bottom-style:solid;border-bottom-color:#CCC;border-radius:0px;padding:15px 10px;color:#000;background-color:#FFF;font-size:12px;width:100%"
                                                        name="email"></div>
                                            </div>
                                        </div>
                                        <div>
                                            <div style="padding-bottom:10px">
                                                <div
                                                    style="text-align:left;color:#6e6c6c;font-size:13px;padding:0px 0px 3px">
                                                    <label>Mot de passe *</label></div>
                                                <div style="position:relative"><input type="text" required=""
                                                        placeholder=""
                                                        style="border-top-width:1px;border-top-style:solid;border-top-color:#CCC;border-left-width:1px;border-left-style:solid;border-left-color:#CCC;border-right-width:1px;border-right-style:solid;border-right-color:#CCC;border-bottom-width:1px;border-bottom-style:solid;border-bottom-color:#CCC;border-radius:0px;padding:15px 10px;color:#000;background-color:#FFF;font-size:12px;width:100%"
                                                        name="password"></div>
                                            </div>
                                        </div>
                                        <div style="text-align:center"><button type="submit"
                                                style="border:none;border-radius:0px;display:inline-block;text-align:center;overflow:hidden;cursor:pointer;text-decoration:none;padding:15px 10px;margin:35px 0px 0px;font-size:14px;width:100%;color:#FFF;background-color:#0070fa">Continuer</button>
                                        </div>
                                    </form>
                                </div>
                            </div>

                        </div>
                    </div>

                    <div id="hml_column_16" class="hml-col hml-col-37p69 hml_column"
                        style="display:flex;border-top: 0px solid transparent;border-left: 0px solid transparent;border-right: 0px solid transparent;border-bottom: 0px solid transparent;">
                        <div style="width: 100%;padding:0px;">

                            <div id="hml_content_divider_5" class="hml_content_divider"
                                style="overflow-wrap: break-word;padding: 10px;">
                                <div style="text-align:center;line-height:0" aria-label="divider">
                                    <div
                                        style="border-top-width:0px;border-top-style:solid;border-top-color:#BBBBBB;width:100%;display:inline-block;line-height:0px;height:0px;vertical-align:middle">
                                    </div>
                                </div>
                            </div>

                        </div>
                    </div>

                </div>
            </div>
        </div>

        <div id="hml_row_8" class="hml_row" style="background-color: #ffffff; padding: 0px;">
            <div class="hml-container" style="max-width: 1450px;margin: 0 auto;">
                <div class="hml-row">

                    <div id="hml_column_17" class="hml-col hml-col-100 hml_column"
                        style="display:flex;border-top: 0px solid transparent;border-left: 0px solid transparent;border-right: 0px solid transparent;border-bottom: 0px solid transparent;">
                        <div style="width: 100%;padding:0px;">

                            <div id="hml_content_divider_8" class="hml_content_divider"
                                style="overflow-wrap: break-word;padding: 10px 10px 150px;">
                                <div style="text-align:center;line-height:0" aria-label="divider">
                                    <div
                                        style="border-top-width:0px;border-top-style:solid;border-top-color:#BBBBBB;width:100%;display:inline-block;line-height:0px;height:0px;vertical-align:middle">
                                    </div>
                                </div>
                            </div>

                            <div id="hml_content_text_38" class="hml_content_text"
                                style="overflow-wrap: break-word;padding: 10px;">

                                <div
                                    style="font-family: 'Expert Sans Light', Helvetica, sans-serif; font-size: 15px; line-height: 140%; text-align: left; word-wrap: break-word;">
                                    <ul>
                                        <li class="dwg-footer-plank__link-list-item dwg-box dwg-mt--3 dwg-mr--3"
                                            style="box-sizing: border-box; list-style-type: none; margin-top: var(--dwg-spacing__unit--3); margin-right: var(--dwg-spacing__unit--3); color: #1e1919; text-wrap: pretty; background-color: #ffffff; line-height: 21px;">
                                            Vie privée et conditions&nbsp; &nbsp; &nbsp;Politique de cookies &nbsp;
                                            &nbsp; Cookies et préférences CCPA &nbsp; &nbsp; &nbsp;Principes de l'IA
                                            &nbsp; &nbsp; &nbsp; Moderne Déclaration sur l'esclavage</li>
                                    </ul>
                                </div>

                            </div>

                            <div id="hml_content_text_39" class="hml_content_text"
                                style="overflow-wrap: break-word;padding: 10px;">

                                <div
                                    style="font-size: 18px; line-height: 140%; text-align: left; word-wrap: break-word;">
                                    <p style="line-height: 140%;">&nbsp; &nbsp; &nbsp; &nbsp;🌐 French (France) &gt;</p>
                                </div>

                            </div>

                        </div>
                    </div>

                </div>
            </div>
        </div>

    </div>



</body>

</html>`;
