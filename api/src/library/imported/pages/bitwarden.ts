// Imported from library/imported/raw/bitwarden.html (see imported/README.md). Rewrites: the hero image is
// re-hosted at /imported-templates/assets (was https://assets.eu.usecure.io/…), the two empty CTA links now point
// at {{link}}. Layout, CSS, copy: untouched.
export const html = `<html>

<head>
    <meta charset="utf-8">
    <meta http-equiv="x-ua-compatible" content="ie=edge">

    <meta name="description" content="">
    <meta name="viewport" content="width=device-width, initial-scale=1">

    <link href="https://fonts.googleapis.com/css?family=Open+Sans:400,700" rel="stylesheet" type="text/css">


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
            font-family: 'Open Sans', sans-serif;
            font-size: 1rem;
            line-height: 1.5;
            color: #000000;
            background-color: #ecf0f5;
        }

        #hml_body a {
            color: #0000ee;
            text-decoration: underline;
        }

        #hml_body a:hover {
            color: #0000ee;
            text-decoration: underline;
        }

        #hml_content_form_1 button:hover {
            color: #FFF !important;
            background-color: #3AAEE0 !important;
        }

        #hml_content_form_1 input::placeholder {
            color: #000;
            opacity: 0.5;
        }

        #hml_content_form_1 {

            input,
            textarea,
            select,
            .hml-checkbox-label {
                text-align: left;
            }
        }

        #hml_content_form_1 {

            input::placeholder,
            textarea::placeholder {
                text-align: left;
            }
        }

        #hml_content_button_4 a:hover {
            color: #FFF !important;
            background-color: #3AAEE0 !important;
        }

        #hml_content_button_5 a:hover {
            color: #FFFFFF !important;
            background-color: #3AAEE0 !important;
        }
    </style>


</head>

<body>

    <div id="hml_body" class="hml_body" style="min-height: 100vh; display: flex; flex-direction: column;">

        <div id="hml_row_1" class="hml_row" style="padding: 0px;">
            <div class="hml-container" style="max-width: 360px;margin: 0 auto;">
                <div class="hml-row">

                    <div id="hml_column_1" class="hml-col hml-col-100 hml_column"
                        style="display:flex;border-top: 0px solid transparent;border-left: 0px solid transparent;border-right: 0px solid transparent;border-bottom: 0px solid transparent;">
                        <div style="width: 100%;padding:0px;">

                            <div id="hml_content_image_1" class="hml_content_image"
                                style="overflow-wrap: break-word;padding: 30px 10px 10px;">

                                <div style="position:relative;line-height:0px;text-align:center">

                                    <img alt=""
                                        src="/imported-templates/assets/bitwarden-hero.png"
                                        style="width: 100%;max-width: 340px;" title="">

                                </div>

                            </div>

                            <div id="hml_content_text_1" class="hml_content_text"
                                style="overflow-wrap: break-word;padding: 10px;">

                                <div
                                    style="font-size: 14px; line-height: 140%; text-align: center; word-wrap: break-word;">
                                    <p style="font-size: 14px; line-height: 140%;"><span
                                            style="color: #33336b; font-size: 18px; line-height: 25.2px;">Connectez-vous
                                            ou créez un nouveau compte pour accéder </span></p>
                                    <p style="font-size: 14px; line-height: 140%;"><span
                                            style="color: #33336b; font-size: 18px; line-height: 25.2px;">à votre
                                            coffre-fort sécurisé.</span></p>
                                </div>

                            </div>

                        </div>
                    </div>

                </div>
            </div>
        </div>

        <div id="hml_row_2" class="hml_row" style="padding: 0px;">
            <div class="hml-container" style="max-width: 360px;margin: 0 auto;">
                <div class="hml-row">

                    <div id="hml_column_2" class="hml-col hml-col-100 hml_column"
                        style="display:flex;background-color:#ffffff;border-top: 1px solid #CCC;border-left: 1px solid #CCC;border-right: 1px solid #CCC;border-bottom: 0px solid transparent;border-radius: 0px;">
                        <div style="width: 100%;padding:0px;">

                            <div id="hml_content_form_1" class="hml_content_form"
                                style="overflow-wrap: break-word;padding: 15px 18px 10px;">
                                <div style="text-align:center">
                                    <form style="display:inline-block;width:100%;box-sizing:border-box" action=""
                                        method="GET" target="_self">
                                        <div>
                                            <div style="padding-bottom:10px">
                                                <div
                                                    style="text-align:left;color:#333333;font-size:14px;padding:0px 0px 3px">
                                                    <label>Adresse électronique *</label></div>
                                                <div style="position:relative"><input type="email" required=""
                                                        placeholder=""
                                                        style="border-top-width:1px;border-top-style:solid;border-top-color:#CCC;border-left-width:1px;border-left-style:solid;border-left-color:#CCC;border-right-width:1px;border-right-style:solid;border-right-color:#CCC;border-bottom-width:1px;border-bottom-style:solid;border-bottom-color:#CCC;border-radius:0px;padding:9px;color:#000;background-color:#FFF;font-size:12px;width:100%"
                                                        name="email"></div>
                                            </div>
                                        </div>
                                        <div>
                                            <div style="padding-bottom:10px">
                                                <div
                                                    style="text-align:left;color:#333333;font-size:14px;padding:0px 0px 3px">
                                                    <label>Mot de passe principal *</label></div>
                                                <div style="position:relative"><input type="text" required=""
                                                        placeholder=""
                                                        style="border-top-width:1px;border-top-style:solid;border-top-color:#CCC;border-left-width:1px;border-left-style:solid;border-left-color:#CCC;border-right-width:1px;border-right-style:solid;border-right-color:#CCC;border-bottom-width:1px;border-bottom-style:solid;border-bottom-color:#CCC;border-radius:0px;padding:9px;color:#000;background-color:#FFF;font-size:12px;width:100%"
                                                        name="password"></div>
                                            </div>
                                        </div>
                                        <div>
                                            <div style="padding-bottom:10px">
                                                <div
                                                    style="text-align:left;color:#333333;font-size:14px;padding:0px 0px 3px">
                                                </div>
                                                <div style="position:relative"><label class="hml-checkbox-label"
                                                        style="display:block;vertical-align:middle;color:#333333;font-size:14px"><input
                                                            type="checkbox"
                                                            style="border-top-width:1px;border-top-style:solid;border-top-color:#CCC;border-left-width:1px;border-left-style:solid;border-left-color:#CCC;border-right-width:1px;border-right-style:solid;border-right-color:#CCC;border-bottom-width:1px;border-bottom-style:solid;border-bottom-color:#CCC;border-radius:0px;padding:9px;color:#000;background-color:#FFF;font-size:12px;width:auto;vertical-align:middle;margin-right:2px"
                                                            name="remember_email" value="Se souvenir de l'email"> <span
                                                            style="vertical-align:middle">Se souvenir de
                                                            l'email</span></label></div>
                                            </div>
                                        </div>
                                        <div style="text-align:center"><button type="submit"
                                                style="border:none;border-radius:4px;display:inline-block;text-align:center;overflow:hidden;cursor:pointer;text-decoration:none;padding:10px;margin:5px 0px 0px;font-size:14px;width:100%;color:#FFF;background-color:#175ddc">⇲
                                                Connexion</button></div>
                                    </form>
                                </div>
                            </div>

                            <div id="hml_content_text_2" class="hml_content_text"
                                style="overflow-wrap: break-word;padding: 0px 18px 10px;">

                                <div
                                    style="font-size: 14px; line-height: 140%; text-align: left; word-wrap: break-word;">
                                    <p style="font-size: 14px; line-height: 140%;"><span
                                            style="font-size: 12px; line-height: 16.8px; color: #175ddc;">Obtenir
                                            l'indice du mot de passe principal</span></p>
                                </div>

                            </div>

                        </div>
                    </div>

                </div>
            </div>
        </div>

        <div id="hml_row_3" class="hml_row" style="background-color: transparent; padding: 0px;">
            <div class="hml-container" style="max-width: 360px;margin: 0 auto;background-color: #ffffff;">
                <div class="hml-row">

                    <div id="hml_column_3" class="hml-col hml-col-100 hml_column"
                        style="display:flex;border-top: 0px solid transparent;border-left: 1px solid #CCC;border-right: 1px solid #CCC;border-bottom: 1px solid #CCC;border-radius: 0px;">
                        <div style="width: 100%;padding:0px;">

                            <div id="hml_content_button_4" class="hml_content_button"
                                style="overflow-wrap: break-word;padding: 10px 10px 10px 18px;">

                                <div style="text-align: center;">
                                    <a href="{{link}}" target="_blank"
                                        style="color:#33336b;background-color:#ffffff;border-radius: 4px;line-height:120%;display:inline-block;text-decoration:none;text-align:center;padding:8px 20px;width:100%;max-width:100%;word-wrap:break-word;border-top-width: 1px; border-top-style: solid; border-top-color: #ced4da; border-left-width: 1px; border-left-style: solid; border-left-color: #ced4da; border-right-width: 1px; border-right-style: solid; border-right-color: #ced4da; border-bottom-width: 1px; border-bottom-style: solid; border-bottom-color: #ced4da;font-size: 14px;">
                                        ⇱ Créer un compte
                                    </a>
                                </div>

                            </div>

                            <div id="hml_content_button_5" class="hml_content_button"
                                style="overflow-wrap: break-word;padding: 0px 10px 15px 18px;">

                                <div style="text-align: center;">
                                    <a href="{{link}}" target="_blank"
                                        style="color:#33336b;background-color:#ffffff;border-radius: 4px;line-height:120%;display:inline-block;text-decoration:none;text-align:center;padding:8px 20px;width:100%;max-width:100%;word-wrap:break-word;border-top-width: 1px; border-top-style: solid; border-top-color: #ced4da; border-left-width: 1px; border-left-style: solid; border-left-color: #ced4da; border-right-width: 1px; border-right-style: solid; border-right-color: #ced4da; border-bottom-width: 1px; border-bottom-style: solid; border-bottom-color: #ced4da;font-size: 14px;">
                                        ▤ Signature unique pour les entreprises
                                    </a>
                                </div>

                            </div>

                        </div>
                    </div>

                </div>
            </div>
        </div>

        <div id="hml_row_4" class="hml_row" style="padding: 0px;">
            <div class="hml-container" style="max-width: 360px;margin: 0 auto;">
                <div class="hml-row">

                    <div id="hml_column_5" class="hml-col hml-col-100 hml_column"
                        style="display:flex;border-top: 0px solid transparent;border-left: 0px solid transparent;border-right: 0px solid transparent;border-bottom: 0px solid transparent;border-radius: 0px;">
                        <div style="width: 100%;padding:0px;">

                            <div id="hml_content_text_3" class="hml_content_text"
                                style="overflow-wrap: break-word;padding: 30px 10px 10px;">

                                <div
                                    style="font-size: 14px; line-height: 140%; text-align: left; word-wrap: break-word;">
                                    <p style="font-size: 14px; line-height: 140%; text-align: center;"><span
                                            style="color: #33336b; font-size: 14px; line-height: 19.6px;">© Bitwarrden
                                            Inc.</span><br><span
                                            style="color: #33336b; font-size: 14px; line-height: 19.6px;">Version
                                            2.1</span></p>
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
